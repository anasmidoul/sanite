#!/bin/sh
# Installs salud, or brings it up to date, for this user of this Mac only. No administrator password, no Node.js needed.
# To remove it: log out, then  rm -rf ~/.local/share/salud-cli ~/.local/bin/salud
set -eu

# One function, called on the last line: a download that breaks off halfway runs nothing.
main() {
  url=https://github.com/anasmidoul/salud-cli/releases/latest/download/salud.mcpb
  dir=$HOME/.local/share/salud-cli
  bin=$HOME/.local/bin

  [ "$(uname)" = Darwin ] || stop "salud works only on macOS."
  case $("$dir/salud" status 2> /dev/null || true) in "A "*) stop "A salud session is open. Type salud logout first, then repeat this line." ;; esac

  echo "Downloading salud (about 90 MB)..."
  rm -rf "$dir.new"
  mkdir -p "$dir.new" "$bin"
  curl -fL --progress-bar "$url" -o "$dir.new/salud.zip"
  unzip -q "$dir.new/salud.zip" -d "$dir.new"
  rm "$dir.new/salud.zip"
  "$dir.new/salud" regions > /dev/null || stop "salud does not start on this Mac. It needs macOS 13.5 or later. Nothing was changed."
  rm -rf "$dir"
  mv "$dir.new" "$dir"
  ln -sf "$dir/salud" "$bin/salud"

  echo "salud is installed."
  [ -d "/Applications/Google Chrome.app" ] || [ -d "$HOME/Applications/Google Chrome.app" ] || echo "It also needs Google Chrome: https://www.google.com/chrome"
  case ":$PATH:" in
    *":$bin:"*) ;;
    *)
      path='export PATH="$HOME/.local/bin:$PATH"'
      rc=${ZDOTDIR:-$HOME}/.zshrc
      if [ "${SHELL##*/}" = zsh ] && { grep -qsF "$path" "$rc" || printf '\n%s\n' "$path" >> "$rc"; } 2> /dev/null; then
        echo "Open a new Terminal window first, so that it knows the command."
      else
        echo "Add this line to the settings file of your shell: $path"
      fi ;;
  esac
  echo "In the terminal:     salud regions"
  echo "With Claude Code:    claude mcp add --scope user salud -- ~/.local/bin/salud mcp"
}

stop() {
  rm -rf "$dir.new"
  echo "$1" >&2
  exit 1
}

main
