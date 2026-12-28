#!/bin/sh
# Sets up "salud serve" as a service on an Ubuntu 24.04 machine of your own. Read docs/server.md first.
#   sudo sh linux/setup.sh https://my-server.example.ts.net          the real one, for yourself alone
#   sudo sh linux/setup.sh https://my-server.example.ts.net --demo   the invented portal, to try the link
# It listens at 127.0.0.1:8787 only. The https in front of it is yours to set up: a tunnel or a web server on this machine.
# To remove it: systemctl disable --now salud; rm -rf /opt/salud /var/lib/salud /etc/systemd/system/salud.service /etc/apt/apt.conf.d/52salud; userdel salud
set -eu

main() {
  url=${1:-} demo=${2:-}
  cd "$(dirname "$0")/.."
  [ "$(id -u)" = 0 ] || stop "Start it with sudo."
  case $url in https://?*) ;; *) stop "Give the https address that leads to this machine, for example https://my-server.example.ts.net" ;; esac
  case $url in *[!A-Za-z0-9:/.-]*) stop "That address has something in it that does not belong there." ;; esac
  case $demo in ""|--demo) ;; *) stop "The second word can only be --demo." ;; esac

  export DEBIAN_FRONTEND=noninteractive
  apt-get update -q
  # urw-base35 and liberation: without them the pages of a report lack letters. The tool then refuses to show them.
  apt-get install -qy --no-install-recommends ca-certificates curl xz-utils xvfb xauth poppler-utils procps unattended-upgrades fonts-liberation fonts-dejavu-core fonts-urw-base35
  case $(uname -m) in
    x86_64)
      node=x64 sum=e18f625c59096773a08eabc889e41a9b44a265478ca3ad36441b66f8216dde17
      if [ ! -x /opt/google/chrome/chrome ]; then
        curl -fsSL https://dl.google.com/linux/direct/google-chrome-stable_current_amd64.deb -o /tmp/chrome.deb
        apt-get install -qy /tmp/chrome.deb # It brings its own source for updates, which Ubuntu does not take from by itself.
        rm /tmp/chrome.deb
      fi ;;
    *) stop "Google publishes Chrome for Linux on x86-64 processors only." ;;
  esac

  cat > /etc/apt/apt.conf.d/52salud <<APT
APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
Unattended-Upgrade::Origins-Pattern:: "origin=Google LLC,archive=stable";
APT

  systemctl stop salud 2> /dev/null || true
  id salud > /dev/null 2>&1 || useradd --system --home-dir /var/lib/salud --shell /usr/sbin/nologin salud
  install -d -m 755 /opt/salud
  if [ "$(/opt/salud/node/bin/node --version 2> /dev/null || true)" != "$version" ]; then
    curl -fsSL "https://nodejs.org/dist/$version/node-$version-linux-$node.tar.xz" -o /opt/salud/node.tar.xz
    echo "$sum  /opt/salud/node.tar.xz" | sha256sum -c -
    rm -rf /opt/salud/node
    mkdir /opt/salud/node
    tar -xJf /opt/salud/node.tar.xz -C /opt/salud/node --strip-components=1
    rm /opt/salud/node.tar.xz
  fi
  PATH=/opt/salud/node/bin:$PATH
  rm -rf /opt/salud/app
  mkdir /opt/salud/app
  cp -R package.json package-lock.json tsconfig.json tsconfig.build.json src test /opt/salud/app
  (cd /opt/salud/app && npm ci --ignore-scripts --no-audit --no-fund && npm run build)

  run="dist/main.js serve $url"
  [ -z "$demo" ] || run="test/demo.ts $url"
  cat > /etc/systemd/system/salud.service <<UNIT
[Unit]
Description=salud serve, for its owner alone
After=network-online.target
Wants=network-online.target

[Service]
User=salud
StateDirectory=salud
StateDirectoryMode=0700
WorkingDirectory=/opt/salud/app
Environment=HOME=/var/lib/salud
ExecStart=/opt/salud/node/bin/node $run
Restart=on-failure
RestartSec=5
# First it logs out of the portal and deletes the session. That can take half a minute.
KillMode=mixed
TimeoutStopSec=45
# Health data must not reach the disk in other ways.
MemorySwapMax=0
LimitCORE=0
# One Chrome needs less than one gigabyte. A page that wants more ends the session, not the machine.
MemoryMax=75%
TasksMax=600
# The tool itself lets Chrome reach no address near this machine. This is a second wall, which also holds if Chrome itself is broken into.
IPAddressAllow=localhost
IPAddressDeny=link-local multicast 10.0.0.0/8 172.16.0.0/12 192.168.0.0/16 100.64.0.0/10 168.63.129.16/32 fc00::/7
ProtectSystem=strict
ProtectHome=yes
PrivateTmp=yes
ProtectKernelTunables=yes
ProtectKernelModules=yes
ProtectControlGroups=yes
# There is no NoNewPrivileges here: Chrome's own sandbox can need it. Without that sandbox Chrome does not start.

[Install]
WantedBy=multi-user.target
UNIT
  systemctl daemon-reload

  if [ -z "$demo" ] && [ ! -e /var/lib/salud/.cache/salud-serve/key ]; then
    install -d -o salud -g salud -m 700 /var/lib/salud
    (cd /opt/salud/app && runuser -u salud -- env HOME=/var/lib/salud /opt/salud/node/bin/node dist/main.js serve key)
  fi
  systemctl enable --now salud
  for _ in 1 2 3 4 5 6 7 8 9 10; do curl -fsS http://127.0.0.1:8787/health > /dev/null 2>&1 && break; sleep 1; done
  curl -fsS http://127.0.0.1:8787/health > /dev/null || stop "It does not answer. See: journalctl -u salud"
  echo
  echo "salud runs at 127.0.0.1:8787. The connector for your AI program is $url/mcp"
  [ -z "$demo" ] || { sleep 1; journalctl -u salud -n 5 -o cat | grep "Access key"; }
}
version=v24.24.0
stop() { echo "$1" >&2; exit 1; }

main "$@"
