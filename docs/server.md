# Folio Server

Want your study on your laptop to appear on your desktop? Run Folio Server on **one private computer** and open its address from both browsers. It stores one reader’s library in SQLite. The host must be running when you browse or make changes.

For a library in one browser, [open Folio](https://rootisgod.github.io/Folio/) or extract [Folio.zip](https://rootisgod.github.io/Folio/Folio.zip) and open `Folio.html`. Both work without a server.

## Before you start

1. If you already use Folio, open your existing library and choose **Settings → Save full backup**. Put the downloaded `.folio` file somewhere private.
2. Download [Folio-Server.zip](https://github.com/rootisgod/Folio/releases/latest/download/Folio-Server.zip) from the [latest release](https://github.com/rootisgod/Folio/releases/latest). Extract it to a folder you can write to. Keep the files together.
3. Choose **Node.js** or **Docker Compose** below. Start with the local address. To use other computers, [connect to the host](#open-the-same-library-on-another-computer).

## Start with Node.js on Windows, macOS or Linux

Install the latest patch of [Node.js 24 or 26 LTS](https://nodejs.org/en/download) on the host. The ZIP already contains the application. Node provides [SQLite](https://nodejs.org/api/sqlite.html), so there is no separate database or npm installation step.

| Computer | Start in the extracted folder |
| --- | --- |
| Windows | Double-click `Start-Windows.bat`. |
| macOS | Open `Start-Mac.command` or run `node server.js` in Terminal. |
| Linux | Run `sh Start-Linux.sh` in a terminal. |

On all three systems you can run `node server.js`. Open **[http://127.0.0.1:4317/](http://127.0.0.1:4317/)** in a browser. Leave the terminal open. Press **Ctrl+C** to stop. Opening the enclosed HTML directly shows a reminder to start the server.

By default, only this computer can connect and anyone on it can use this library. For a shared computer, set a password before importing. Create a text file named `.env` beside `server.js` with the password line described below, then restart.

## Start with Docker Compose

Use a current Docker Engine with Compose or Docker Desktop. Docker supplies Node.js. These instructions also work in the source repository.

1. Create a private plain text file called `.env` in the same folder as `compose.yaml`. Enter `FOLIO_PASSWORD=` followed by a unique password of at least 12 characters. A long random mix of letters and numbers works well. Check that the filename does not end in `.txt`.
2. In a terminal in that folder, run `docker compose up -d --build`.
3. Open **[http://127.0.0.1:4317/](http://127.0.0.1:4317/)**. Sign in with the username **folio** and your password.

Compose publishes the port on [the host’s loopback address](https://docs.docker.com/engine/network/port-publishing/). The named volume `folio-data` holds `/data/folio.db` across container replacements. Use `docker compose stop` and `docker compose start`. **Avoid [`docker compose down -v`](https://docs.docker.com/reference/cli/docker/compose/down/)**, which removes the volume containing your library. Anyone with Docker administrator access can read the data and configuration.

## Back up and restore in the browser

On first use, choose **Restore a backup** and select your `.folio` file, or import a full Logos XML export. The server never reads a previously saved browser library automatically.

| I want to… | In Folio |
| --- | --- |
| Download a complete backup | Click **Folio Server** in the toolbar or open **Settings**. Choose **Save full backup**. Save the `.folio` file outside the server folder and Docker volume. |
| Restore a library | Choose **Restore a backup** on the welcome screen, or **Settings → Restore**. Check the date and counts. **Cancel** leaves the server unchanged. Confirm to replace the setup on every connected device. |
| Add study projects | Choose **Save shelves only**. On the receiving library, use **Restore** to preview the `.json` file, then **Merge backup**. |
| Add more Logos books | Use **Import library** with a fresh full XML export. Check removals, then confirm. Smart Shelves recalculate and missing shelf references are remembered. |
| Move back to the website or offline edition | Save a full backup on the server. Open the other edition and restore that file there. The copies then work independently. |

A full backup includes the catalogue, new arrivals, Study Shelves, Smart Shelf rules, Working Shelf, preferences, series choices, saved spine colours and spine photos. It excludes credentials, server settings, Logos book text, the original XML, the Logos database and temporary online cover estimates. **Keep backups private.** They are unencrypted. The limit is 256 MB, with up to 96 MB of catalogue and setup data. Keep your XML separately.

A restore preview runs on your device. After you confirm, Folio sends the backup to your server. It checks the file again and replaces the setup in a single transaction. Save a fresh backup before replacing your setup. You never need to copy files into a container.

## Open the same library on another computer

Folio Server is for one person on a trusted private network. Anyone with access can download, change or replace the whole library. Keep it off the public internet. Choose one connection method.

### Through an existing SSH connection

If you already use SSH to reach the host, you can leave the server on its local address. On the second computer, replace `user@host` with your SSH login and run this [local port forward](https://man.openbsd.org/ssh.1#L).

```sh
ssh -N -L 127.0.0.1:4317:127.0.0.1:4317 user@host
```

While SSH runs, open [http://127.0.0.1:4317/](http://127.0.0.1:4317/) on the second computer. Stop the tunnel with Ctrl+C.

### Through a private HTTPS reverse proxy

Use a dedicated hostname serving Folio at the root path. Configure your private proxy to forward requests to `http://127.0.0.1:4317`, preserve the original `Host` and `Authorization` headers, and set `X-Forwarded-Proto` to `https`. Allow uploads of at least 256 MB and enough time for large backups. Keep API responses out of the proxy cache.

In `.env`, set `FOLIO_PASSWORD` and add `FOLIO_ORIGIN=https://folio.example.org`, replacing the example with your actual HTTPS origin. Include the port if it differs from 443. Restart Node or run `docker compose up -d` to apply the configuration. Open that address on your devices and sign in as **folio**.

### With a private HTTPS certificate on the Node.js host

If you manage your own certificates, set a password in `.env` and add these lines. Substitute the host’s private IP address, trusted name and certificate paths. Only allow your private devices through the host firewall.

```dotenv
FOLIO_HOST=192.168.1.20
FOLIO_ORIGIN=https://folio.example.org:4317
FOLIO_TLS_CERT=fullchain.pem
FOLIO_TLS_KEY=private.key
```

Restart Node and open the configured HTTPS address. Each device must trust the certificate. [HTTP Basic authentication](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Authentication) needs a protected connection, and some browser features such as Refresh Spines need a [secure context](https://developer.mozilla.org/en-US/docs/Web/Security/Defenses/Secure_Contexts).

## What is shared

Folio shares the catalogue, shelves, settings, language, appearance preference and saved artwork. **Quick open** stays specific to each browser so one device can use Logos desktop and another can use Logos web. A backup includes the downloading browser’s choice. Navigation, open dialogs, temporary cover estimates and sample changes stay on that device.

Other visible tabs check for changes every five seconds and when you return to them. Folio waits while you review a file, select books or have a dialog open. Finish the current save before moving devices. If two devices edit an older setup, the first completed save wins. Review the warning and reload the older tab before repeating its edit. Folio does not merge concurrent edits.

The browser parses your XML and sends the catalogue data, including tags and ratings, to your server. **Refresh Spines** reads the Logos database locally and sends resource IDs, cover fingerprints and colour strips. Uploaded spine photos are stored on your server. Online cover lookup still sends an individual resource ID directly to Logos when enabled.

On HTTPS or localhost a supported browser can keep up to 16 recent Logos covers for seven days. The cover cache is private to that browser profile. It stays out of SQLite and backups. Use **Settings → Clear recent covers** on each device to remove these previews. For a reverse proxy, serve `/folio-covers.js` from Folio alongside the application. If the browser blocks the worker, individual lookups still work for the current session.

## Update or troubleshoot

- **Before an update**, download a full backup. For Node, stop the server, replace the application files with the new ZIP contents and keep `data/`, `.env` and your certificates. For Docker, retain the same Compose project and volume, replace the distribution files and run `docker compose up -d --build`. Reload open tabs.
- **Empty library after moving folders?** Check the server address and data location before importing. Node uses `data/folio.db` beside `server.js`. Set `FOLIO_DATA_DIR` to a persistent local folder to choose another location. Keep the live database on one host, outside cloud-synced folders and network shares. Point only Folio at this directory.
- **Port already in use?** Set `FOLIO_PORT=4318` in `.env` and restart. Open `http://127.0.0.1:4318/`. For Docker, this changes the host port.
- **Password file?** With Node or a custom container, set `FOLIO_PASSWORD_FILE` to the path of a private text file containing your password. Use one password setting at a time. The supplied Compose file uses `FOLIO_PASSWORD`. Process environment variables take priority over `.env` values.
- **Connection lost?** Keep the tab open, restart the server if needed and choose **Try again**. Check the shelf after reconnecting. If a newer library has been saved, reload to see it. For a failed import, photo or restore, retry the original action.
