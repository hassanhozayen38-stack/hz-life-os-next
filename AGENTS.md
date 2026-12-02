# HZ Life OS

- Publish completed HZ Life OS updates to GitHub Releases in the private `hassanhozayen38-stack/hz-life-os-next` repository after verification.
- Push the matching source commit, attach the installable packages for the platforms included in the update, and check the release download links. Build Android updates with the existing application ID and release signing key.
- Keep release assets and source code in the private repository. Use a platform-specific release for platform-only updates so the main release still points to the latest set of packages across platforms.
- Mark each completed update as the latest release, and include the version number in every downloadable package filename.
- When Android widget styling or layouts change, update the corresponding launcher picker previews in the same change. Verify that each widget provider references its updated preview and that those assets are included in the signed APK. Check the widget picker on a device or emulator when available.
