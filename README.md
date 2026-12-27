This extension was created to migrate my global keyboard shortcuts from Linux Mint to Fedora 
Workstation 45 running Gnome.

These can be defined in Gnome settings but this lets me easily share between hosts. 

This also uses my Gnome-specific `focus_or_launch` script for some shortcuts, which launches an app if it's not running, or switches to it if it is running.

`focus_or_launch` needs to be available in the path. I save it in `~/.local/bin/`.



## Installation

### Prerequisites

- GNOME Shell
- Git
- `glib-compile-schemas` (provided by the `glib2` package on Fedora)

On Fedora, install the required packages:

```bash
sudo dnf install git glib2
```

### 1. Clone the repository

```bash
git clone https://github.com/<username>/gnome-shortcuts-extension.git
cd gnome-shortcuts-extension
```

If you have already downloaded the repository, **change to its directory instead**.

### 2. Install the extension

```bash
dest="$HOME/.local/share/gnome-shell/extensions/mint-shortcuts@praful.local"

mkdir -p "$dest"

cp -a extension.js metadata.json schemas "$dest/"
```

Copy the default shortcuts configuration only if one does not already exist:

```bash
if [[ ! -f "$dest/shortcuts.json" ]]; then
    cp shortcuts.json "$dest/"
fi
```

### 3. Compile the GSettings schema

```bash
glib-compile-schemas --strict "$dest/schemas/"
```

This step is essential. Without the compiled schema, GNOME Shell will fail to enable the extension.

### 4. Restart GNOME Shell

On Wayland, log out and log back in.

On X11, press Alt+F2, enter `r` and press Enter.

### 5. Enable the extension

```bash
gnome-extensions enable mint-shortcuts@praful.local
```

Verify that the extension is active:

```bash
gnome-extensions info mint-shortcuts@praful.local
```

### 6. Configure shortcuts

Edit the installed configuration file:

```bash
vim ~/.local/share/gnome-shell/extensions/mint-shortcuts@praful.local/shortcuts.json
```

After changing the configuration, reload the extension:

```bash
gnome-extensions disable mint-shortcuts@praful.local
gnome-extensions enable mint-shortcuts@praful.local
```

## Updating

From the cloned repository directory:

```bash
git pull

dest="$HOME/.local/share/gnome-shell/extensions/mint-shortcuts@praful.local"

gnome-extensions disable mint-shortcuts@praful.local

cp -a extension.js metadata.json schemas "$dest/"
glib-compile-schemas --strict "$dest/schemas/"
```

Log out and log back in, then enable the extension:

```bash
gnome-extensions enable mint-shortcuts@praful.local
```

Your existing `shortcuts.json` is preserved.

## Troubleshooting

Check the extension status:

```bash
gnome-extensions info mint-shortcuts@praful.local
```

Display recent GNOME Shell errors:

```bash
journalctl --user -b --since '5 minutes ago' -o cat |
    grep -i -A 10 'Extension mint-shortcuts'
```

If the error refers to a missing `gschemas.compiled` file, recompile the schema and log out and back in:

```bash
glib-compile-schemas --strict \
    ~/.local/share/gnome-shell/extensions/mint-shortcuts@praful.local/schemas/
```

Check that user extensions are enabled globally:

```bash
gsettings get org.gnome.shell disable-user-extensions
```

If necessary:

```bash
gsettings set org.gnome.shell disable-user-extensions false
```

## Uninstalling

Back up your personalised `shortcuts.json` before uninstalling.

```bash
gnome-extensions disable mint-shortcuts@praful.local
gnome-extensions uninstall mint-shortcuts@praful.local
```

Log out and log back in.
