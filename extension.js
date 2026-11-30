import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Meta from 'gi://Meta';
import Shell from 'gi://Shell';
import St from 'gi://St';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as Util from 'resource:///org/gnome/shell/misc/util.js';
import * as Screenshot from 'resource:///org/gnome/shell/ui/screenshot.js';
const IFACE = `<node><interface name="org.praful.FocusOrLaunch"><method name="Run"><arg type="s" direction="in" name="request"/><arg type="s" direction="out" name="result"/></method><method name="Windows"><arg type="s" direction="out" name="result"/></method></interface></node>`;
export default class MintShortcuts extends Extension {
  enable() {
    const [, bytes] = GLib.file_get_contents(`${this.path}/shortcuts.json`);
    this.items = JSON.parse(new TextDecoder().decode(bytes)).custom;
    this.settings = this.getSettings(); this.names = [];
    for (const item of this.items) {
      if (!item.keys.length || item.action === 'screenshot') continue;
      const key = `shortcut-${item.id}`;
      Main.wm.addKeybinding(key, this.settings, Meta.KeyBindingFlags.NONE, Shell.ActionMode.NORMAL, () => {
        try {this.run(item);} catch (e) {console.error(e); Main.notify('Mint shortcuts', String(e));}
      });
      this.names.push(key);
    }
    this.bus = Gio.DBusExportedObject.wrapJSObject(IFACE, {
      Run: request => {try {this.run(JSON.parse(request)); return 'ok';} catch (e) {return String(e);} },
      Windows: () => JSON.stringify(global.get_window_actors().map(a => this.identities(a.meta_window))),
    });
    this.bus.export(Gio.DBus.session, '/org/praful/FocusOrLaunch');
  }
  identities(w) {
    const app = Shell.WindowTracker.get_default().get_window_app(w);
    return [w.get_wm_class(), w.get_wm_class_instance(), w.get_gtk_application_id(), w.get_sandboxed_app_id(), app?.get_id()].filter(Boolean);
  }
  focus(item) {
    const normalize = s => s.toLowerCase().replace(/\.desktop$/, '');
    const wanted = item.match.map(normalize);
    const ws = global.workspace_manager.get_active_workspace();

    const findTarget = () => {
      const windows = global.display
        .get_tab_list(Meta.TabList.NORMAL_ALL, null)
        .filter(w => this.identities(w)
          .some(s => wanted.includes(normalize(s))));

      return (!item.global &&
        windows.find(w => w.located_on_workspace(ws))) ||
        windows[0];
    };

    const existing = findTarget();
    if (existing && existing === global.display.focus_window)
      return;

    if (!existing)
      Util.spawn(item.argv);

    // Allow the shortcut handler to finish and new windows to appear.
    let attempts = 0;
    this.focusTimers ??= new Set();

    const timer = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 100, () => {
      const target = findTarget();

      if (target) {
        target.unminimize();
        const timestamp = global.display.get_current_time_roundtrip();
        Main.activateWindow(target, timestamp);

        //logging for debugging
        // if (attempts === 0)
        // console.warn(`FocusOrLaunch: target=${target.get_title()} timestamp=${timestamp}`);
      }

      if ((target && global.display.focus_window === target) ||
        ++attempts >= 30) {
        this.focusTimers.delete(timer);
        return GLib.SOURCE_REMOVE;
      }

      return GLib.SOURCE_CONTINUE;
    });

    this.focusTimers.add(timer);
  }
  run(item) {
    switch (item.action) {
      case 'focus': this.focus(item); break;
      case 'command': Util.spawn(item.argv); break;
      case 'screenshot': Screenshot.showScreenshotUI(); break;
      case 'center': {
        const w = global.display.focus_window;
        if (w && !w.is_fullscreen()) {
          const area = w.get_work_area_current_monitor(), rect = w.get_frame_rect();
          w.move_frame(true, Math.round(area.x + (area.width - rect.width) / 2), Math.round(area.y + (area.height - rect.height) / 2));
        } break;
      }
      case 'touchpad': {
        const s = new Gio.Settings({schema_id: 'org.gnome.desktop.peripherals.touchpad'});
        s.set_string('send-events', s.get_string('send-events') === 'disabled' ? 'enabled' : 'disabled'); break;
      }
      case 'search':
        St.Clipboard.get_default().get_text(St.ClipboardType.PRIMARY, (_clipboard, text) => {
          if (text) Util.spawn(['flatpak', 'run', 'com.brave.Browser', '--new-tab', `https://duckduckgo.com/?q=${encodeURIComponent(text)}`]);
          else Main.notify('Search selected text', 'No primary selection is available.');
        }); break;
    }
  }
  disable() {
    for (const timer of this.focusTimers ?? [])
      GLib.Source.remove(timer);
    this.focusTimers?.clear();
    for (const key of this.names ?? []) Main.wm.removeKeybinding(key);
    this.bus?.unexport(); this.bus = null; this.names = []; this.settings = null; this.items = null;
  }
}
