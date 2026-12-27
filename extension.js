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
  const [,bytes] = GLib.file_get_contents(`${this.path}/shortcuts.json`);
  this.items=JSON.parse(new TextDecoder().decode(bytes)).custom;
  this._pendingFocus=new Map();
  this._enableSticky();
  this.settings=this.getSettings(); this.names=[];
  for (const item of this.items) {
   if (!item.keys.length || item.action==='screenshot') continue;
   const key=`shortcut-${item.id}`;
   Main.wm.addKeybinding(key,this.settings,Meta.KeyBindingFlags.NONE,Shell.ActionMode.NORMAL,()=>{
    try {this.run(item);} catch(e) {console.error(e);Main.notify('Mint shortcuts',String(e));}
   });
   this.names.push(key);
  }
  this.bus=Gio.DBusExportedObject.wrapJSObject(IFACE,{
   Run: request=>{try {this.run(JSON.parse(request));return 'ok';} catch(e){return String(e);}},
   Windows: ()=>JSON.stringify(global.get_window_actors().map(a=>this.identities(a.meta_window))),
  });
  this.bus.export(Gio.DBus.session,'/org/praful/FocusOrLaunch');
 }
 // Sticky rules are independent of how the application was launched.
 _enableSticky() {
  const normalize=s=>s.toLowerCase().replace(/\.desktop$/,'');
  const wanted=new Set(this.items.filter(item=>item.sticky===true && Array.isArray(item.match))
   .flatMap(item=>item.match.filter(Boolean).map(normalize)));
  if (!wanted.size) return;

  const apply=w=>{
   if (!w || w.get_window_type()!==Meta.WindowType.NORMAL || w.is_on_all_workspaces()) return;
   if (this.identities(w).some(id=>wanted.has(normalize(id)))) w.stick();
  };
  // At map time the window's class is more reliable than at window-created.
  this._stickyMapId=global.window_manager.connect('map',(_wm,actor)=>apply(actor.meta_window));
  // Also handle late app IDs and reapply the rule on focus.
  this._stickyFocusId=global.display.connect('notify::focus-window',()=>apply(global.display.focus_window));
  for (const actor of global.get_window_actors()) apply(actor.meta_window);
 }
 _disableSticky() {
  if (this._stickyMapId) global.window_manager.disconnect(this._stickyMapId);
  if (this._stickyFocusId) global.display.disconnect(this._stickyFocusId);
  this._stickyMapId=this._stickyFocusId=0;
 }
 identities(w) {
  const app=Shell.WindowTracker.get_default().get_window_app(w);
  return [w.get_wm_class(),w.get_wm_class_instance(),w.get_gtk_application_id(),w.get_sandboxed_app_id(),app?.get_id()].filter(Boolean);
 }
 focus(item) {
  const normalize=s=>s.toLowerCase().replace(/\.desktop$/,'');
  const wanted=item.match.map(normalize);
  const findTarget=()=>{
   const ws=global.workspace_manager.get_active_workspace();
   const windows=global.display.get_tab_list(Meta.TabList.NORMAL_ALL,null)
    .filter(w=>this.identities(w).some(s=>wanted.includes(normalize(s))));
   if (windows.includes(global.display.focus_window)) return global.display.focus_window;
   return (!item.global && windows.find(w=>w.located_on_workspace(ws))) || windows[0];
  };
  const activate=w=>{
   if (w!==global.display.focus_window) {
    w.unminimize();
    Main.activateWindow(w,global.display.get_current_time_roundtrip());
   }
  };
  const key=item.id ?? JSON.stringify(wanted);
  const target=findTarget();
  if (target) {activate(target);return;}
  if (this._pendingFocus.has(key)) return;
  Util.spawn(item.argv);
  // New windows may not be in the tab list immediately after launch.
  let attempts=0;
  const source=GLib.timeout_add(GLib.PRIORITY_DEFAULT,100,()=>{
   const w=findTarget();
   if (!w && ++attempts<30) return GLib.SOURCE_CONTINUE;
   this._pendingFocus.delete(key);
   if (w) activate(w);
   return GLib.SOURCE_REMOVE;
  });
  this._pendingFocus.set(key,source);
 }
 run(item) {
  switch(item.action) {
   case 'focus': this.focus(item);break;
   case 'command': Util.spawn(item.argv);break;
   case 'screenshot': Screenshot.showScreenshotUI();break;
   case 'center': {
    const w=global.display.focus_window;
    if (w && !w.is_fullscreen()) {
     const area=w.get_work_area_current_monitor(),rect=w.get_frame_rect();
     w.move_frame(true,Math.round(area.x+(area.width-rect.width)/2),Math.round(area.y+(area.height-rect.height)/2));
    }break;
   }
   case 'touchpad': {
    const s=new Gio.Settings({schema_id:'org.gnome.desktop.peripherals.touchpad'});
    s.set_string('send-events',s.get_string('send-events')==='disabled'?'enabled':'disabled');break;
   }
   case 'search':
    St.Clipboard.get_default().get_text(St.ClipboardType.PRIMARY,(_clipboard,text)=>{
     if (text) Util.spawn(['flatpak','run','com.brave.Browser','--new-tab',`https://duckduckgo.com/?q=${encodeURIComponent(text)}`]);
     else Main.notify('Search selected text','No primary selection is available.');
    });break;
  }
 }
 disable() {
  this._disableSticky();
  for (const source of this._pendingFocus?.values()??[]) GLib.Source.remove(source);
  this._pendingFocus=null;
  for (const key of this.names??[]) Main.wm.removeKeybinding(key);
  this.bus?.unexport();this.bus=null;this.names=[];this.settings=null;this.items=null;
 }
}
