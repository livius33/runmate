#!/bin/sh
# Prepares a fresh Ubuntu 24.04 server, once, as root: updates, firewall, Docker, swap, the user `runmate`.
#   ssh root@<ip> 'sh -s' < deploy/setup-server.sh
# Password login is switched off at the end (keys only): keep the root session open until
# `ssh runmate@<ip>` works in a second window.
set -eu
[ "$(id -u)" = 0 ] || { echo "run as root"; exit 1; }
[ -s /root/.ssh/authorized_keys ] || { echo "no SSH key for root: add one first, otherwise you lock yourself out"; exit 1; }
export DEBIAN_FRONTEND=noninteractive

apt-get update -q
apt-get -y -q upgrade
apt-get -y -q install ufw unattended-upgrades git curl ca-certificates
# Security updates install themselves; a needed reboot happens at 04:00 UTC.
cat > /etc/apt/apt.conf.d/52runmate <<'CONF'
APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
Unattended-Upgrade::Automatic-Reboot "true";
Unattended-Upgrade::Automatic-Reboot-Time "04:00";
CONF

ufw allow OpenSSH
ufw allow 80/tcp
ufw allow 443
ufw logging off                        # blocked packets would be logged with visitor IP addresses
ufw --force enable

install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "$VERSION_CODENAME") stable" > /etc/apt/sources.list.d/docker.list
apt-get update -q
apt-get -y -q install docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin

# The build needs more than 4 GB now and then.
if ! swapon --show | grep -q /swapfile; then
  fallocate -l 4G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
  grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

# Member of `docker`, which equals root rights on this machine: protect its SSH key accordingly. No sudo.
id runmate >/dev/null 2>&1 || adduser --disabled-password --gecos "" runmate
usermod -aG docker runmate
install -d -m 700 -o runmate -g runmate /home/runmate/.ssh
install -m 600 -o runmate -g runmate /root/.ssh/authorized_keys /home/runmate/.ssh/authorized_keys

# Root stays reachable with the key (updates of the system itself), never with a password.
printf 'PasswordAuthentication no\nKbdInteractiveAuthentication no\nPermitRootLogin prohibit-password\n' > /etc/ssh/sshd_config.d/10-runmate.conf
sshd -t && systemctl reload ssh

docker compose version
echo "Server ready. Next: ssh runmate@<ip>"
