#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
if [ -f .env ]; then echo 'O ficheiro .env ja existe; nada foi alterado.'; exit 0; fi
cat > .env <<EOF2
POSTGRES_PASSWORD=$(openssl rand -hex 24)
JWT_SECRET=$(openssl rand -hex 48)
ENCRYPTION_KEY=$(openssl rand -base64 32 | tr -d '\n')
OPENAI_API_KEY=
OPENAI_MODEL=gpt-4.1-mini
ADMIN_BOOTSTRAP_EMAIL=
ADMIN_BOOTSTRAP_PASSWORD=
EOF2
chmod 600 .env
echo 'Configuracao segura criada em .env.'
