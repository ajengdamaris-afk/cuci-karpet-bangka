#!/bin/bash
cd "$(dirname "$0")"
echo "Menjalankan Aplikasi Operasional Cuci Karpet Bangka..."
(sleep 1 && open "http://localhost:8088") &
python3 server.py
