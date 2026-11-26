"""
Servidor local para o Personalizador 3D de Árvore de Nomes de Família.
Inicia o servidor HTTP e abre o navegador automaticamente.
"""

import http.server
import socketserver
import webbrowser
import os
import sys

PORT = 8080

class Handler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        # Desativa cache para desenvolvimento
        self.send_header('Cache-Control', 'no-store, must-revalidate')
        super().end_headers()

    def do_GET(self):
        if self.path.startswith('/log?'):
            import urllib.parse
            query = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
            msg = query.get('msg', [''])[0]
            print('BROWSER LOG:', msg)
            self.send_response(200)
            self.send_header('Content-Type', 'text/plain')
            self.end_headers()
            self.wfile.write(b'OK')
            return
        super().do_GET()

def main():
    # Garante que o diretório de execução seja a pasta onde está este script
    script_dir = os.path.dirname(os.path.abspath(__file__))
    os.chdir(script_dir)

    # Tenta usar a porta 8080, ou 8081, 8082 se ocupada
    port = PORT
    httpd = None
    for p in range(PORT, PORT + 20):
        try:
            httpd = socketserver.TCPServer(("", p), Handler)
            port = p
            break
        except OSError:
            continue

    if not httpd:
        print("Erro: Nenhuma porta disponível encontrada.")
        sys.exit(1)

    url = f"http://localhost:{port}"
    print("=" * 60)
    print("🎄 FAMILY PRINT 3D — ÁRVORE DE NOMES DE FAMÍLIA")
    print("=" * 60)
    print(f"Servidor rodando em: {url}")
    print("Pressione Ctrl+C para encerrar o servidor.")
    print("=" * 60)

    # Abre o navegador automaticamente
    webbrowser.open(url)

    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\nServidor encerrado com sucesso.")

if __name__ == "__main__":
    main()
