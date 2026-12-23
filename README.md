# VIT Desk

A personal dashboard for **VIT Chennai** students, built on VTOP. Works on a phone or laptop.

- **Today:** classes, rooms, and whether you can skip each one
- **Leave planner:** what a few days away does to every course
- **FAT target:** what you need in the remaining assessments
- **Deadlines:** exams from VTOP plus your own tasks

Not affiliated with VIT.

## Run it

Needs [Node.js](https://nodejs.org) 20 or newer.

```bash
npm install
npm start          # open http://localhost:3000
```

Press **Try sample data** to look around, or **Sync VTOP** to sign in.

### On your phone

Connect the phone and laptop to the same Wi-Fi, then run `HOST=0.0.0.0 npm start`
(PowerShell: `$env:HOST="0.0.0.0"; npm start`) and open `http://<laptop-ip>:3000` on the phone.

This connection is plain HTTP, so your password can be read by others on the network.
Only do it on a network you trust, such as your own hotspot. Each device keeps its own copy of the data.

## Your data

- Your password is sent to VTOP and is not written anywhere.
- Synced data and tasks stay in the browser on that device.
- The server keeps the VTOP session in memory only.

## Certificate errors

If sync fails with a certificate error, the safe fix is to save VTOP's intermediate certificate
from your browser and start with `NODE_EXTRA_CA_CERTS=/path/to/cert.pem npm start`.
`VTOP_INSECURE_TLS=1` turns certificate checking off; avoid it, especially on shared Wi-Fi.

## Status

**Sync has not been tried against the real VTOP.** The tests run against a stand-in site.
If a screen is empty or wrong after syncing, VTOP's page layout probably differs; the fix is in
`server/parsers.js`.

```bash
npm test
```

Research notes: [docs/RESEARCH.md](docs/RESEARCH.md). Credits: [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
