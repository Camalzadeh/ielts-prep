#!/usr/bin/env bash
# Pack a built program folder into a .deb:  build_deb.sh <built folder> <output folder>
set -euo pipefail
app="$(readlink -f "$1")"; mkdir -p "$2"; out="$(readlink -f "$2")"
here="$(dirname "$(readlink -f "$0")")"
version="$(cat "$app/VERSION")"
root="$(mktemp -d)"; trap 'rm -rf "$root"' EXIT
chmod 755 "$root"
mkdir -p "$root/DEBIAN" "$root/opt" "$root/usr/bin" "$root/usr/share/applications" "$root/usr/share/icons/hicolor/256x256/apps"
cp -a "$app" "$root/opt/ielts-prep"
chmod -R u+rwX,go+rX,go-w "$root/opt/ielts-prep"
install -m 755 "$here/ielts-prep" "$root/usr/bin/ielts-prep"
install -m 644 "$here/ielts-prep.desktop" "$root/usr/share/applications/ielts-prep.desktop"
install -m 644 "$app/launcher/ielts.png" "$root/usr/share/icons/hicolor/256x256/apps/ielts-prep.png"
install -m 755 "$here/prerm" "$root/DEBIAN/prerm"
cat > "$root/DEBIAN/control" <<CONTROL
Package: ielts-prep
Version: $version
Architecture: amd64
Maintainer: Humbat Jamalov <noreply@github.com>
Installed-Size: $(du -sk "$root/opt" | cut -f1)
Depends: libc6 (>= 2.28)
Section: education
Priority: optional
Homepage: https://camalzadeh.github.io/ielts-prep/
Description: IELTS practice on your own computer
 Listening, Reading, Writing and Speaking practice, exam mode and full mock
 exams, with your results kept on your own computer.
CONTROL
dpkg-deb --root-owner-group -Zxz --build "$root" "$out/ielts-prep.deb"
