# Ubuntu 24.04 VPS Deployment Guide (`kbdaftar.com` — `87.237.226.95`)

## 1. DNS Setup (WafaTech)
Once `kbdaftar.com` is **Active** in WafaTech → **DNS Management**, add:
- `A` | `@` | `87.237.226.95`
- `A` | `www` | `87.237.226.95`

## 2. First-Time Ubuntu Server Setup (Run via SSH / Termius)
```bash
sudo apt update && sudo apt upgrade -y

# Add 2 GB swap (important for 2 GB RAM VPS builds)
sudo fallocate -l 2G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab

# Install Node.js 22, pnpm, PM2, Nginx, Certbot, Git
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs nginx certbot python3-certbot-nginx git ufw
sudo npm install -g pnpm@9.15.3 pm2

# Firewall (allow SSH, HTTP, HTTPS only)
sudo ufw allow OpenSSH
sudo ufw allow 'Nginx Full'
sudo ufw --force enable
```

## 3. Clone & Configure Environment
```bash
sudo mkdir -p /var/www/kbdaftar
sudo chown -R $USER:$USER /var/www/kbdaftar
cd /var/www/kbdaftar
git clone <YOUR_GIT_REPO_URL> .
```

Create `/var/www/kbdaftar/.env` (never commit this file):
```env
NODE_ENV=production
PORT=5000
FRONTEND_URL=https://kbdaftar.com
ALLOWED_ORIGINS=https://kbdaftar.com,https://www.kbdaftar.com

DATABASE_URL=<YOUR_SUPABASE_POSTGRES_URL>
CLERK_SECRET_KEY=<YOUR_CLERK_SECRET_KEY>
CLERK_PUBLISHABLE_KEY=<YOUR_CLERK_PUBLISHABLE_KEY>
VITE_CLERK_PUBLISHABLE_KEY=<YOUR_CLERK_PUBLISHABLE_KEY>
PLATFORM_ADMIN_EMAILS=<YOUR_ADMIN_EMAIL>
```

## 4. Install, Build & Start Backend (PM2)
```bash
cd /var/www/kbdaftar
pnpm install --no-frozen-lockfile
pnpm --filter @workspace/api-server run build
pnpm --filter @workspace/saudi-accounting run build

pm2 start deploy/ecosystem.config.cjs
pm2 save
pm2 startup
```

Verify backend health:
```bash
curl http://127.0.0.1:5000/api/healthz
```

## 5. Configure Nginx & Free SSL (Let's Encrypt)
```bash
sudo cp /var/www/kbdaftar/deploy/nginx-kbdaftar.conf /etc/nginx/sites-available/kbdaftar
sudo ln -sf /etc/nginx/sites-available/kbdaftar /etc/nginx/sites-enabled/kbdaftar
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t && sudo systemctl reload nginx

# Free HTTPS SSL certificate
sudo certbot --nginx -d kbdaftar.com -d www.kbdaftar.com
```

## 6. Future Updates
```bash
cd /var/www/kbdaftar
git pull origin main
pnpm install --no-frozen-lockfile
pnpm --filter @workspace/api-server run build
pnpm --filter @workspace/saudi-accounting run build
pm2 restart kbdaftar-api
```
