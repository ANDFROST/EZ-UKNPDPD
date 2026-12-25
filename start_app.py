#!/usr/bin/env python3
"""
Server Lokal Aplikasi CBT UKMPPD Simulator
Membuka aplikasi web dan menyediakan deteksi otomatis serta penyimpanan paket soal ke disk.
"""

import http.server
import socketserver
import os
import sys
import glob
import json
import base64
import importlib
import importlib.util
import webbrowser

def run_update_packs():
    """Jalankan tools/update_packs.py untuk menyinkronkan index dan bundle."""
    script_path = os.path.join(DIRECTORY, "tools", "update_packs.py")
    if not os.path.isfile(script_path):
        return
    spec = importlib.util.spec_from_file_location("update_packs", script_path)
    if spec and spec.loader:
        mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mod)
        if hasattr(mod, "update_packs"):
            mod.update_packs()

PORT = 8080
ACTIVE_PORT = 8080
DIRECTORY = os.path.dirname(os.path.abspath(__file__))

def get_local_ip():
    import socket
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("8.8.8.8", 80))
        ip = s.getsockname()[0]
        s.close()
        return ip
    except Exception:
        try:
            return socket.gethostbyname(socket.gethostname())
        except Exception:
            return "127.0.0.1"

class UKMPPDRequestHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=DIRECTORY, **kwargs)

    def do_OPTIONS(self):
        self.send_response(200)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()

    def do_GET(self):
        # API endpoint info jaringan agar HP Android dalam 1 WiFi bisa langsung akses
        if self.path == "/api/network-info" or self.path.startswith("/api/network-info?"):
            self.send_response(200)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("Cache-Control", "no-cache")
            self.end_headers()
            local_ip = get_local_ip()
            info = {
                "local_ip": local_ip,
                "port": ACTIVE_PORT,
                "mobile_url": f"http://{local_ip}:{ACTIVE_PORT}/index.html"
            }
            self.wfile.write(json.dumps(info).encode("utf-8"))
            return

        # API endpoint folder paket soal (baca dari data/folders.json)
        if self.path == "/api/folders" or self.path.startswith("/api/folders?"):
            self.send_response(200)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("Cache-Control", "no-cache, no-store, must-revalidate")
            self.send_header("X-Storage-Backend", "local-server")
            self.end_headers()
            folders_path = os.path.join(DIRECTORY, "data", "folders.json")
            data = []
            if os.path.isfile(folders_path):
                try:
                    with open(folders_path, "r", encoding="utf-8") as f:
                        loaded = json.load(f)
                        if isinstance(loaded, list):
                            data = loaded
                except Exception as e:
                    print(f"[!] Error membaca folders.json: {e}")
            self.wfile.write(json.dumps(data, ensure_ascii=False).encode("utf-8"))
            return

        # API endpoint untuk memindai pack soal secara live dari folder data/packs
        if self.path == "/api/packs" or self.path == "/api/packs/" or self.path.startswith("/api/packs?"):
            self.send_response(200)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("Cache-Control", "no-cache, no-store, must-revalidate")
            self.end_headers()

            packs_dir = os.path.join(DIRECTORY, "data", "packs")
            results = []
            if os.path.exists(packs_dir):
                for fpath in sorted(glob.glob(os.path.join(packs_dir, "*.json"))):
                    try:
                        with open(fpath, "r", encoding="utf-8") as f:
                            data = json.load(f)
                            if "pack_info" in data:
                                data["pack_info"]["_filename"] = os.path.basename(fpath)
                            results.append(data)
                    except Exception as e:
                        print(f"[!] Error membaca {fpath}: {e}")

            self.wfile.write(json.dumps(results, ensure_ascii=False).encode("utf-8"))
            return

        return super().do_GET()

    def do_POST(self):
        # Endpoint penyimpanan perubahan pack soal langsung ke berkas disk
        if self.path == "/api/save-pack":
            try:
                content_len = int(self.headers.get('Content-Length', 0))
                post_body = self.rfile.read(content_len)
                req_data = json.loads(post_body.decode('utf-8'))

                pack = req_data.get("pack", {})
                filename = req_data.get("filename") or pack.get("pack_info", {}).get("_filename")

                if not filename:
                    judul = pack.get("pack_info", {}).get("judul", "pack_ukmppd")
                    import re
                    safe_title = re.sub(r'[^a-zA-Z0-9_-]', '_', judul).strip('_')
                    filename = f"{safe_title}.json"
                elif not filename.endswith(".json"):
                    filename += ".json"

                # Filter path traversal
                filename = os.path.basename(filename)
                packs_dir = os.path.join(DIRECTORY, "data", "packs")
                os.makedirs(packs_dir, exist_ok=True)
                target_path = os.path.join(packs_dir, filename)

                # Simpan berkas JSON
                with open(target_path, "w", encoding="utf-8") as f:
                    json.dump(pack, f, indent=2, ensure_ascii=False)

                print(f"[✓] Berhasil menyimpan paket soal ke disk: {target_path}")

                # Jalankan sinkronisasi index dan bundle
                try:
                    run_update_packs()
                except Exception as ex:
                    print(f"[!] Info update_packs: {ex}")

                self.send_response(200)
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.send_header("Access-Control-Allow-Origin", "*")
                self.end_headers()
                resp = {
                    "success": True,
                    "message": f"Paket berhasil disimpan ke berkas data/packs/{filename}",
                    "filename": filename
                }
                self.wfile.write(json.dumps(resp).encode('utf-8'))
                return
            except Exception as e:
                print(f"[!] Error /api/save-pack: {e}")
                self.send_response(500)
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.end_headers()
                self.wfile.write(json.dumps({"success": False, "error": str(e)}).encode('utf-8'))
                return

        # Endpoint simpan daftar folder paket soal ke data/folders.json
        elif self.path == "/api/folders":
            try:
                content_len = int(self.headers.get('Content-Length', 0))
                post_body = self.rfile.read(content_len)
                req_data = json.loads(post_body.decode('utf-8'))
                folders = req_data if isinstance(req_data, list) else req_data.get("folders", [])
                if not isinstance(folders, list):
                    raise ValueError("Payload harus berupa array 'folders'.")
                data_dir = os.path.join(DIRECTORY, "data")
                os.makedirs(data_dir, exist_ok=True)
                folders_path = os.path.join(data_dir, "folders.json")
                with open(folders_path, "w", encoding="utf-8") as f:
                    json.dump(folders, f, indent=2, ensure_ascii=False)
                self.send_response(200)
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.send_header("Access-Control-Allow-Origin", "*")
                self.end_headers()
                self.wfile.write(json.dumps({
                    "success": True,
                    "storage": "local-server",
                    "count": len(folders)
                }).encode('utf-8'))
                return
            except Exception as e:
                print(f"[!] Error /api/folders: {e}")
                self.send_response(500)
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.end_headers()
                self.wfile.write(json.dumps({"success": False, "error": str(e)}).encode('utf-8'))
                return

        # Endpoint hapus pack soal dari disk lokal
        elif self.path == "/api/delete-pack":
            try:
                content_len = int(self.headers.get('Content-Length', 0))
                post_body = self.rfile.read(content_len)
                req_data = json.loads(post_body.decode('utf-8'))

                raw_filename = req_data.get("filename") or ""
                pack_id = req_data.get("id") or ""
                safe_name = os.path.basename(raw_filename) if raw_filename else ""
                if safe_name and not safe_name.endswith(".json"):
                    safe_name += ".json"

                packs_dir = os.path.join(DIRECTORY, "data", "packs")
                deleted = False
                deleted_file = ""

                if safe_name:
                    candidate = os.path.join(packs_dir, safe_name)
                    if os.path.isfile(candidate):
                        os.remove(candidate)
                        deleted = True
                        deleted_file = safe_name

                if not deleted and pack_id and os.path.isdir(packs_dir):
                    for fpath in glob.glob(os.path.join(packs_dir, "*.json")):
                        try:
                            with open(fpath, "r", encoding="utf-8") as f:
                                data = json.load(f)
                            if data.get("pack_info", {}).get("id") == pack_id:
                                os.remove(fpath)
                                deleted = True
                                deleted_file = os.path.basename(fpath)
                                break
                        except Exception:
                            pass

                if deleted:
                    print(f"[✓] Berhasil menghapus paket soal dari disk: {deleted_file}")
                    try:
                        run_update_packs()
                    except Exception as ex:
                        print(f"[!] Info update_packs: {ex}")

                self.send_response(200)
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.send_header("Access-Control-Allow-Origin", "*")
                self.end_headers()
                self.wfile.write(json.dumps({
                    "success": True,
                    "deleted": deleted,
                    "storage": "local-server",
                    "filename": deleted_file,
                    "message": f"Paket {deleted_file} dihapus dari disk." if deleted else "Berkas paket tidak ditemukan di disk."
                }).encode('utf-8'))
                return
            except Exception as e:
                print(f"[!] Error /api/delete-pack: {e}")
                self.send_response(500)
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.end_headers()
                self.wfile.write(json.dumps({"success": False, "error": str(e)}).encode('utf-8'))
                return

        # Endpoint upload gambar dari browser langsung ke folder data/images/
        elif self.path == "/api/upload-image":
            try:
                content_len = int(self.headers.get('Content-Length', 0))
                post_body = self.rfile.read(content_len)
                req_data = json.loads(post_body.decode('utf-8'))

                filename = req_data.get("filename", "uploaded_image.png")
                data_url = req_data.get("data_url", "")

                if "," in data_url:
                    _, b64_data = data_url.split(",", 1)
                else:
                    b64_data = data_url

                img_bytes = base64.b64decode(b64_data)
                images_dir = os.path.join(DIRECTORY, "data", "images")
                os.makedirs(images_dir, exist_ok=True)

                # Kompresi otomatis server-side (< 200 KB, maks 900px, WebP/JPEG 75-80%) jika Pillow tersedia
                try:
                    from io import BytesIO
                    Image = importlib.import_module("PIL.Image")
                    if len(img_bytes) > 195 * 1024:
                        im = Image.open(BytesIO(img_bytes))
                        if im.mode in ("RGBA", "P", "LA"):
                            bg = Image.new("RGB", im.size, (255, 255, 255))
                            if im.mode == "P":
                                im = im.convert("RGBA")
                            bg.paste(im, mask=im.split()[-1] if "A" in im.mode else None)
                            im = bg
                        elif im.mode != "RGB":
                            im = im.convert("RGB")
                        if max(im.width, im.height) > 900:
                            resample = getattr(getattr(Image, "Resampling", Image), "LANCZOS")
                            im.thumbnail((900, 900), resample)
                        base_name, _ = os.path.splitext(filename)
                        for q_val in (80, 75, 70, 60):
                            buf = BytesIO()
                            im.save(buf, "WEBP", quality=q_val, method=4)
                            if buf.tell() <= 195 * 1024 or q_val == 60:
                                img_bytes = buf.getvalue()
                                filename = base_name + ".webp"
                                break
                except Exception:
                    pass

                target_path = os.path.join(images_dir, filename)
                with open(target_path, "wb") as f:
                    f.write(img_bytes)

                rel_path = f"data/images/{filename}"
                print(f"[✓] Berhasil menyimpan gambar ke: {target_path}")

                self.send_response(200)
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.send_header("Access-Control-Allow-Origin", "*")
                self.end_headers()
                self.wfile.write(json.dumps({"success": True, "path": rel_path}).encode('utf-8'))
                return
            except Exception as e:
                print(f"[!] Error /api/upload-image: {e}")
                self.send_response(500)
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.end_headers()
                self.wfile.write(json.dumps({"success": False, "error": str(e)}).encode('utf-8'))
                return

        return super().do_POST()

    def log_message(self, format, *args):
        # Filter static file log clutter
        if "GET /api/packs" in args[0] or "POST /api/" in args[0]:
            print(f"[API] {args[0]}")
        elif not any(ext in args[0] for ext in [".svg", ".css", ".png", ".ico", ".js"]):
            print(f"[HTTP] {args[0]}")

def find_available_port(start_port=8080, max_attempts=20):
    import socket
    for port in range(start_port, start_port + max_attempts):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            if s.connect_ex(('localhost', port)) != 0:
                return port
    return start_port

def run():
    global ACTIVE_PORT
    os.chdir(DIRECTORY)
    port = find_available_port(8080)
    ACTIVE_PORT = port
    local_ip = get_local_ip()
    server_address = ("0.0.0.0", port)
    
    socketserver.ThreadingTCPServer.allow_reuse_address = True
    with socketserver.ThreadingTCPServer(server_address, UKMPPDRequestHandler) as httpd:
        url = f"http://localhost:{port}/index.html"
        mobile_url = f"http://{local_ip}:{port}/index.html"
        print("=" * 64)
        print("   CBT UKMPPD SIMULATOR - SERVER LOKAL AKTIF (DESKTOP & ANDROID)")
        print("=" * 64)
        print(f"[*] Akses di Laptop      : {url}")
        print(f"[*] Akses di HP/Android  : {mobile_url}")
        print(f"    (Pastikan HP & Laptop terhubung di WiFi/Hotspot yang sama)")
        print(f"[*] Folder pack soal     : {os.path.join(DIRECTORY, 'data', 'packs')}")
        print("=" * 64)
        print("[*] Membuka browser web...")
        
        try:
            webbrowser.open(url)
        except Exception:
            pass

        print("[*] Tekan Ctrl+C di terminal ini untuk menghentikan server.")
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\n[!] Server dihentikan. Selamat belajar dan sukses UKMPPD!")
            sys.exit(0)

if __name__ == "__main__":
    run()
