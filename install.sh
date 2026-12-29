#!/bin/sh
# Installs sanite, or brings it up to date, for this user of this Mac only. No administrator password, no Node.js needed.
# To remove it: log out, then  rm -rf ~/.local/share/sanite ~/.local/bin/sanite
set -eu

# One function, called on the last line: a download that breaks off halfway runs nothing.
main() {
  url=https://github.com/anasmidoul/sanite/releases/latest/download/sanite.mcpb
  dir=$HOME/.local/share/sanite
  bin=$HOME/.local/bin

  [ "$(uname)" = Darwin ] || stop "sanite works only on macOS."
  case $("$dir/sanite" status 2> /dev/null || true) in "A "*) stop "A sanite session is open. Type sanite logout first, then repeat this line." ;; esac

  echo "Downloading sanite (about 90 MB)..."
  rm -rf "$dir.new"
  mkdir -p "$dir.new" "$bin"
  curl -fL --progress-bar "$url" -o "$dir.new/sanite.zip"
  unzip -q "$dir.new/sanite.zip" -d "$dir.new"
  rm "$dir.new/sanite.zip"
  "$dir.new/sanite" regions > /dev/null || stop "sanite does not start on this Mac. It needs macOS 13.5 or later. Nothing was changed."
  rm -rf "$dir"
  mv "$dir.new" "$dir"
  ln -sf "$dir/sanite" "$bin/sanite"

  echo "sanite is installed."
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
  echo "In the terminal:     sanite regions"
  echo "With Claude Code:    claude mcp add --scope user sanite -- ~/.local/bin/sanite mcp"
}

stop() {
  rm -rf "$dir.new"
  echo "$1" >&2
  exit 1
}

main
