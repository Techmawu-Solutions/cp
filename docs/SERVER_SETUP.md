# Working version: server setup and how to move it

**Moving everything to another server or to AWS?** Follow `docs/MOVING_SERVERS.md` in the private **cpback** repository, step by step. It covers this website together with the API, the database, the uploaded files and the background work, in the right order. This page is the reference for the website part only.

This page records every setting behind the working version at https://classroom.techmawu.com, so it can be rebuilt on another server or on AWS. The Vercel demo is separate and is not covered here; see the Deploy section of the README.

Secret values (the server's address, SSH port, SSH key) are deliberately not written here, because this repository is public. The table in section 2.3 says where each one is kept.

## 1. What is running, and where

| Piece | Where | What it does |
|---|---|---|
| DNS record | Cloudflare, zone `techmawu.com` | `classroom` A record to the VPS's IP address, **DNS only** (grey cloud, not proxied) |
| Source code | GitHub `Techmawu-Solutions/cp-classroom` (private), branch `main` | Same code as public `cp`; only this repository deploys to the server |
| Build and deploy | GitHub Actions in cp-classroom, `.github/workflows/ci.yml`, job "Deploy the working version (VPS)" | Checks, builds a Next.js standalone server, uploads it over SSH, runs `scripts/deploy/vps-deploy.sh` |
| Web domain | Hestia on the VPS, user `admin`, domain `classroom.techmawu.com`, Let's Encrypt on | nginx answers on 80/443 and passes every request to the app |
| nginx proxy template | `/usr/local/hestia/data/templates/web/nginx/katon-classroom-3100.tpl` and `.stpl` | Made by `scripts/deploy/hestia-proxy-template.sh` from Hestia's `default` template; sends requests to `127.0.0.1:3100` |
| App files | `/home/admin/apps/cp-classroom/releases/<date-time-commit>/`, with `current` a link to the live one | The last 3 releases are kept for rollback. Never inside `public_html` |
| Process manager | pm2 6, installed for `admin` in `/home/admin/.local/pm2`; its state is in `/home/admin/.pm2` | Runs `current/server.js` as the process `cp-classroom` on `127.0.0.1:3100` |
| Start on boot | systemd unit `/etc/systemd/system/pm2-admin.service` (enabled) | Runs `pm2 resurrect` at boot, which restarts the saved process list |
| Node.js | System install on the VPS, v24 (Next.js 16 needs 20.9 or newer) | Must be on the PATH of a non-interactive SSH session |

The VPS also hosts other apps, including cpback (`classapi.techmawu.com`). Moving the working version does not move them.

**The website keeps no data of its own.** Schools, people, marks, payments and uploaded files are all in cpback: its database and its `storage` folder. Moving the website alone moves none of them. (Only the Vercel demo keeps its data in the visitor's browser.)

## 2. The settings, by place

### 2.1 Cloudflare

- Record: type `A`, name `classroom`, content: the server's public IPv4 address, proxy status **DNS only**.
- DNS only means visitors reach the server directly and Hestia's Let's Encrypt certificate is what they see. If the cloud is turned orange later, set Cloudflare's SSL/TLS mode to **Full (strict)**, or pages loop or fail.

### 2.2 GitHub: the two repositories

- Public `cp` feeds the Vercel demo. Private `cp-classroom` feeds the server. They hold the same code.
- The local checkout pushes to both at once (README, Deploy):
  ```bash
  git remote set-url --add --push origin https://github.com/Techmawu-Solutions/cp.git
  git remote set-url --add --push origin https://github.com/Techmawu-Solutions/cp-classroom.git
  ```
- The deploy job runs only where the variable `VPS_DEPLOY_PATH` is set, which is cp-classroom alone.

### 2.3 GitHub: secrets and variables

**Organisation secrets** (Techmawu-Solutions, Settings, Secrets and variables, Actions). They are shared with cpback, and cp-classroom has been given access to them (Repository access). Public `cp` must never get access.

| Secret | Holds |
|---|---|
| `VPS_HOST` | the server's IP address or host name |
| `VPS_PORT` | the server's SSH port |
| `VPS_USER` | `admin` |
| `VPS_SSH_KEY` | a private SSH key whose public half is in `/home/admin/.ssh/authorized_keys` |

GitHub never shows a secret again after it is saved. If a value is lost, make a new one: for the key, run `ssh-keygen -t ed25519 -f deploy_key -N ""`, add `deploy_key.pub` to `authorized_keys` on the server, and paste `deploy_key` into the secret.

**Repository variables** (cp-classroom, Settings, Secrets and variables, Actions, Variables):

| Variable | Value now |
|---|---|
| `VPS_DEPLOY_PATH` | `/home/admin/apps/cp-classroom` |
| `VPS_APP_URL` | `https://classroom.techmawu.com` |
| `VPS_APP_PORT` | not set, so `3100` |
| `VPS_BUILD_ENV` | `NEXT_PUBLIC_DATA_SOURCE=api` and `NEXT_PUBLIC_API_URL=https://classapi.techmawu.com`, one per line; `NEXT_PUBLIC_API_URL_BY_HOST` too when there is a second web address (README, Deploy) |

### 2.4 The server

What was done by hand, once:

1. In Hestia: added the web domain `classroom.techmawu.com` to user `admin` and turned on SSL with Let's Encrypt. Its `public_html` is unused.
2. Ran the first deploy from GitHub. It installed pm2 6 into `~/.local/pm2`, started the app on `127.0.0.1:3100` and saved the pm2 process list.
3. As root, pointed the domain at the app:
   ```bash
   sudo bash /home/admin/apps/cp-classroom/current/hestia-proxy-template.sh admin classroom.techmawu.com 3100
   ```
4. As root, made pm2 start at boot:
   ```bash
   sudo env PATH=$PATH:/usr/bin /home/admin/.local/pm2/node_modules/.bin/pm2 startup systemd -u admin --hp /home/admin
   ```

Everything else happens on every deploy, by `vps-deploy.sh`.

To read the current state on the server:

```bash
~/.local/pm2/node_modules/.bin/pm2 ls                      # cp-classroom online?
~/.local/pm2/node_modules/.bin/pm2 logs cp-classroom       # app logs
readlink ~/apps/cp-classroom/current                       # live release
curl -sI http://127.0.0.1:3100/login | head -1             # app itself
curl -sI https://classroom.techmawu.com/login | head -1    # through nginx
sudo /usr/local/hestia/bin/v-list-web-domain admin classroom.techmawu.com | grep -i proxy
systemctl status pm2-admin --no-pager
```

## 3. Moving to another server

These steps move the website only, and leave cpback where it is. To move both, follow cpback's `docs/MOVING_SERVERS.md` instead.

The build happens on GitHub, so the new server needs only Node.js, a web server in front, and SSH access for the deploy.

### 3.1 Prepare the new server

1. **Node.js 20.9 or newer, installed system-wide** (for example from NodeSource's apt packages), so `node` is found in a non-interactive SSH session. An nvm install in a user's `.bashrc` is not found by the deploy.
2. **A deploy user** (it doesn't have to be `admin`) with the public half of a deploy key in `~/.ssh/authorized_keys`.
3. **Firewall:** the SSH port must accept connections from GitHub's runners, whose addresses change, so allow it from anywhere and rely on key-only login. Open 80 and 443. Port 3100 stays closed; the app listens on `127.0.0.1` only.
4. **The web server in front**, one of:
   - **Hestia** (as now): add the domain, turn on Let's Encrypt, deploy once, then run `hestia-proxy-template.sh` as root (step 3 of section 2.4).
   - **Plain nginx** (no panel): add a site like this, then get a certificate with `sudo certbot --nginx -d classroom.techmawu.com`:
     ```nginx
     server {
         listen 80;
         server_name classroom.techmawu.com;
         location / {
             proxy_pass http://127.0.0.1:3100;
             proxy_http_version 1.1;
             proxy_set_header Host $host;
             proxy_set_header X-Real-IP $remote_addr;
             proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
             proxy_set_header X-Forwarded-Proto $scheme;
             proxy_set_header Upgrade $http_upgrade;
             proxy_set_header Connection "upgrade";
         }
     }
     ```
     Never put the app's files in the web root.

### 3.2 Point the deploy at it

The `VPS_*` secrets are shared with cpback. Changing the organisation secrets would also move cpback's deploys. Instead, add **repository** secrets with the same names in cp-classroom (Settings, Secrets and variables, Actions, Secrets): a repository secret takes the place of an organisation secret with the same name, for that repository only.

| Where | Set |
|---|---|
| cp-classroom repository secrets | `VPS_HOST`, `VPS_PORT`, `VPS_USER`, `VPS_SSH_KEY` for the new server |
| cp-classroom repository variables | `VPS_DEPLOY_PATH` = `/home/<user>/apps/cp-classroom` (outside any web root); `VPS_APP_URL` unchanged unless the address changes; `VPS_APP_PORT` only if 3100 is taken |

### 3.3 Switch over

1. Run the deploy job (Actions, CI, "Run workflow", or re-run the last run on `main`). It installs pm2 and starts the app. The public check fails until DNS points at the new server; that is expected.
2. As root on the new server, run the boot step: `pm2 startup` as in section 2.4, step 4, with the new user's name and home folder.
3. Test the new server before moving DNS: `curl -sI --resolve classroom.techmawu.com:443:<new-ip> https://classroom.techmawu.com/login` (needs the certificate in place; on plain nginx, test on port 80 first).
4. In Cloudflare, change the `classroom` A record to the new IP address.
5. Re-run the deploy job. The public check should now pass.

### 3.4 Retire the old server

As `admin` on the old server:

```bash
~/.local/pm2/node_modules/.bin/pm2 delete cp-classroom && ~/.local/pm2/node_modules/.bin/pm2 save
rm -rf ~/apps/cp-classroom
```

As root: remove the domain in Hestia (or set its proxy template back to `default`). Keep `pm2-admin.service` only if something else on that server runs under pm2; otherwise run `pm2 unstartup systemd`. Delete the old repository secrets' values from your notes.

## 4. Moving to AWS

### 4.1 EC2 or Lightsail (closest to today)

An EC2 instance or a Lightsail instance with Ubuntu is just another server: follow section 3 with the plain nginx option. AWS specifics:

- Give it an **Elastic IP** (Lightsail: a static IP), so the address survives restarts; that address goes in Cloudflare and `VPS_HOST`.
- **Security group** (Lightsail: networking tab): allow the SSH port from anywhere (key-only login), 80 and 443 from anywhere. Nothing else.
- The default user is `ubuntu`; use it as `VPS_USER` or create a deploy user. `VPS_DEPLOY_PATH` becomes `/home/ubuntu/apps/cp-classroom`.
- For the website alone a small instance is enough (at least 1 GB of memory), because the build happens on GitHub. With cpback and its database on the same server, start with about 2 processors and 8 GB.

Nothing in the workflow or the scripts changes.

### 4.2 Managed hosting instead of a server

AWS Amplify Hosting builds and runs Next.js apps itself, like Vercel. It would replace this whole setup (no SSH, pm2 or nginx): connect cp-classroom in Amplify, keep the default build, and set the same `NEXT_PUBLIC_*` values as `VPS_BUILD_ENV` in Amplify's environment variables. Then remove `VPS_DEPLOY_PATH` from cp-classroom so the server deploy stops. Check that the Next.js version in `package.json` is supported by Amplify before choosing this.

## 5. When a web address changes

To add a second web address and keep the first, see "A second web address" in the README.

If the address of the working version changes, also update:

- cpback's production `.env`: `SESSION_DOMAIN`, `SANCTUM_STATEFUL_DOMAINS`, `CORS_ALLOWED_ORIGINS` and `FRONTEND_URL` (sign-in fails otherwise), then `php artisan config:cache`;
- `VPS_BUILD_ENV` in cp-classroom, if cpback's address changes.

## 6. Problems seen so far

| What you see | Meaning | Fix |
|---|---|---|
| `/login` returns 404 with Hestia's "Page Not Found" | nginx is not passing requests to the app | Run `hestia-proxy-template.sh` as root (section 2.4, step 3) |
| 502 Bad Gateway | nginx is set up, the app is not running | `pm2 ls`, `pm2 logs cp-classroom`; re-run the deploy |
| Deploy log: `dial tcp …: i/o timeout` | GitHub couldn't reach the server's SSH port | Usually passes on a re-run; if not, check the firewall allows the SSH port from anywhere |
| Deploy log: `Port 3100 is already used by another program` | Something else holds the port | Set `VPS_APP_PORT` to a free port and run the template script again with that port |
| Deploy log: `node is not installed` | Node isn't on a non-interactive PATH | Install Node system-wide (section 3.1) |
| Deploy log: `SAFETY ABORT` | `VPS_DEPLOY_PATH` is inside `public_html` | Use a folder outside the web root |
| Site down after a reboot | pm2 doesn't start at boot | Run the `pm2 startup` step as root |
