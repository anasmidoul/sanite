#!/bin/sh
# Builds extension/out/sanite.mcpb: a zip with sanite and the Node.js programs that nodejs.org publishes for both kinds of Mac.
# The Claude app installs it as it is, and install.sh unpacks the same file for the terminal.
# Why Node.js is in it: the Claude app has one of its own, but forbids it to start a second process, and the session is one.
set -eu
cd "$(dirname "$0")/.."
version=v24.24.0
out=$PWD/extension/out
rm -rf "$out"
mkdir -p "$out/sanite"

node_for() { # nodejs.org's name of the kind of Mac, the name that uname -m gives it, the checksum from SHASUMS256.txt
  name=node-$version-darwin-$1
  curl -fsSL "https://nodejs.org/dist/$version/$name.tar.xz" -o "$out/$name.tar.xz"
  echo "$3  $out/$name.tar.xz" | shasum -a 256 -c -
  tar -xJf "$out/$name.tar.xz" -C "$out" "$name/bin/node" "$name/LICENSE"
  mv "$out/$name/bin/node" "$out/sanite/node-$2"
  mv "$out/$name/LICENSE" "$out/sanite/node-LICENSE"
}
node_for arm64 arm64 b44dda7ea8b483f634fc68905757ce3f75f20a52467d748a12dfc364eb605960
node_for x64 x86_64 9f749d88dc6e897408052afabe47634f9543b3f79a1e019324cbc8adba4c4862

npm run build
cp -R dist package.json package-lock.json LICENSE THIRD_PARTY_NOTICES.md extension/sanite "$out/sanite"
mv "$out/sanite/dist/main.js" "$out/sanite/dist/sanite" # The hints of the program repeat the name it was started with.
npm ci --prefix "$out/sanite" --omit=dev --omit=optional --ignore-scripts
node -e '
  const [from, to] = process.argv.slice(1).map((file) => fs.realpathSync(file));
  fs.writeFileSync(to + "/manifest.json", JSON.stringify({ ...JSON.parse(fs.readFileSync(from)), version: JSON.parse(fs.readFileSync("package.json")).version }, null, 2));
' extension/manifest.json "$out/sanite"
(cd "$out/sanite" && zip -qrD ../sanite.mcpb .) # -D: Claude's unpacker fails on entries for folders.
cp install.sh "$out"

# Does the packed file start, from a folder with a space in its name and without another Node.js?
mkdir "$out/a try"
unzip -q "$out/sanite.mcpb" -d "$out/a try"
echo '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"build","version":"0"}}}' |
  env -i HOME="$out/a try" PATH=/usr/bin:/bin /bin/sh "$out/a try/sanite" mcp | grep -q '"serverInfo"'
rm -rf "$out/a try"
rm -rf "$out/sanite" "$out"/node-*
ls -lh "$out/sanite.mcpb"
