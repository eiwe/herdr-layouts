// Braille frame pieces for the `braille` layout, chosen by props().part:
//   top     the bar above the sidebar lists: room for the macOS window buttons, then «
//           (fold the sidebar to its rail)
//   footer  :settings and :add-machine under the lists; on the rail, » unfolds it
// Fonts: IBM Plex Mono (SIL OFL 1.1) in ./fonts loads for the whole layout (ui_font).

import { View, div } from "gpui-kit";
import { h_flex } from "gpui-base";
import { props, run, updates, layout, shared, setShared, window } from "herdr";

const C = { text: "#dae0e3", mut: "#8a9499", line: "#262c30", acc: "#2ee6c5", done: "#ffb547" };

function find(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const found = find(child, id);
    if (found) return found;
  }
  return null;
}

// The sidebar's rail goes by its width, not a flag: dragging its edge narrows it too.
const narrow = () => (find(layout(), "sidebar")?.size?.px ?? Infinity) < 160;

// To the rail (on macOS wide enough for the traffic lights), or back to the width it had.
function toggleSidebar() {
  const width = find(layout(), "sidebar")?.size?.px;
  if (!narrow()) setShared("sidebar.width", width);
  setShared("sidebar.collapsed", !narrow());
  run("layout.resize", { id: "sidebar", px: narrow() ? (shared("sidebar.width") ?? 188) : window()?.platform === "macos" ? 76 : 44 });
}

const stop = (_e, cx) => cx.stop_propagation();

export default class BrailleFrame extends View {
  top() {
    return h_flex().size_full().items_center().justify_end().px(10)
      .when(!narrow(), (el) => el.child(div().id("sidebar-fold").text_size(12).text_color(C.mut).cursor_pointer()
        .hover((s) => s.text_color(C.acc)).on_mouse_down("left", stop).on_click(toggleSidebar)
        .tooltip("Fold the sidebar").child("«")));
  }

  footer() {
    const ready = Boolean(updates()?.app?.ready);
    const key = (id, word, short, action, tip) => h_flex().id(id).flex_none().items_center().cursor_pointer()
      .text_color(C.mut).hover((s) => s.text_color(C.text)).on_click(action).tooltip(tip)
      .child(div().text_color(C.acc).child(":"))
      .child(narrow() ? short : word);
    const settings = key("settings", ready ? "settings*" : "settings", ready ? "s*" : "s", () => run("app.settings"),
      ready ? "Settings (an update is ready)" : "Settings");
    const machine = key("machine", "add-machine", "m", () => run("mod.open", { name: "machine-add" }), "Add a machine");
    if (narrow()) {
      return h_flex().size_full().items_center().justify_center().gap(10).text_size(10).border_t(1).border_color(C.line)
        .child(settings)
        .child(div().id("sidebar-unfold").text_size(12).text_color(C.mut).cursor_pointer().hover((s) => s.text_color(C.acc))
          .on_click(toggleSidebar).tooltip("Unfold the sidebar").child("»"));
    }
    return h_flex().size_full().items_center().gap(12).px(8).text_size(10).border_t(1).border_color(C.line)
      .child(settings).child(machine);
  }

  render() {
    return props()?.part === "top" ? this.top() : this.footer();
  }
}
