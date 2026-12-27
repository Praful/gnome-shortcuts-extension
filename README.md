This extension was created to migrate my global keyboard shortcuts from Linux Mint to Fedora 
Workstation 45 running Gnome.

These can be defined in Gnome settings but this lets me easily share between hosts. 

This also uses my Gnome-specific `focus_or_launch` script for some shortcuts, which launches an app if it's not running, or switches to it if it is running.

`focus_or_launch` needs to be available in the path. I save it in `~/.local/bin/`.

## Installation

Clone this repository into `~/.local/share/gnome-shell/extensions/mint-shortcuts@praful.local`.

Log out and back in, then enable the extension:

```sh
gnome-extensions enable mint-shortcuts@praful.local
```

## Updating shortcuts

Edit file `shortcuts.json` to change any application shortcuts.

After editing, relaunch extension:

```
gnome-extensions disable mint-shortcuts@praful.local && gnome-extensions enable mint-shortcuts@praful.local
```
