// Monolith frame pieces for the `monolith` layout, chosen by props().part:
//   top     the bar above the sidebar lists: room for the macOS window buttons, « (fold the
//           sidebar to its rail) and a registration mark (+) in the corner
//   footer  a black "settings" key and an outlined "+ machine" key; on the rail, » unfolds it
// Fonts: Spline Sans Mono (SIL OFL 1.1) in ./fonts loads for the whole layout (ui_font).

import { View, div } from "gpui-kit";
import { h_flex } from "gpui-base";
import { props, run, updates, layout, shared, setShared, window } from "herdr";

const C = { bg: "#d3d6ce", text: "#111310", mut: "#4a4f46", line: "#a9ada3", acc: "#1f3dff", hover: "#c4c8bf" };

function find(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const found = find(child, id);
    if (found) return found;
  }
  return null;
}

const narrow = () => (find(layout(), "sidebar")?.size?.px ?? Infinity) < 160;

function toggleSidebar() {
  const width = find(layout(), "sidebar")?.size?.px;
  if (!narrow()) setShared("sidebar.width", width);
  setShared("sidebar.collapsed", !narrow());
  run("layout.resize", { id: "sidebar", px: narrow() ? (shared("sidebar.width") ?? 208) : window()?.platform === "macos" ? 76 : 44 });
}

const stop = (_e, cx) => cx.stop_propagation();

// A 9 px registration mark: two 1 px strokes in the rule grey, so it never reads as a + button.
const cross = () => div().relative().w(9).h(9).flex_none()
  .child(div().absolute().left(4).top(0).w(1).h(9).bg(C.line))
  .child(div().absolute().left(0).top(4).w(9).h(1).bg(C.line));

export default class MonolithFrame extends View {
  top() {
    return h_flex().size_full().items_center().justify_end().gap(10).px(12)
      .when(!narrow(), (el) => el
        .child(div().id("sidebar-fold").text_size(12).text_color(C.mut).cursor_pointer()
          .hover((s) => s.text_color(C.acc)).on_mouse_down("left", stop).on_click(toggleSidebar)
          .tooltip("Fold the sidebar").child("«"))
        .child(cross()));
  }

  footer() {
    const ready = Boolean(updates()?.app?.ready);
    const solid = (id, label, action, tip) => h_flex().id(id).h(22).px(10).flex_none().items_center().rounded(3)
      .bg(C.text).text_color(C.bg).cursor_pointer().hover((s) => s.bg(C.acc)).tooltip(tip).on_click(action).child(label);
    const outline = (id, label, action, tip) => h_flex().id(id).h(22).px(10).flex_none().items_center().rounded(3)
      .border(1).border_color(C.text).text_color(C.text).whitespace_nowrap().cursor_pointer().hover((s) => s.bg(C.hover))
      .tooltip(tip).on_click(action).child(label);
    const settings = () => run("app.settings");
    if (narrow()) {
      return h_flex().size_full().items_center().justify_center().gap(8).text_size(10).border_t(1).border_color(C.line)
        .child(solid("settings", ready ? "s*" : "s", settings, ready ? "Settings (an update is ready)" : "Settings"))
        .child(div().id("sidebar-unfold").text_size(12).text_color(C.mut).cursor_pointer().hover((s) => s.text_color(C.acc))
          .on_click(toggleSidebar).tooltip("Unfold the sidebar").child("»"));
    }
    return h_flex().size_full().items_center().gap(6).px(10).text_size(10).border_t(1).border_color(C.line)
      .child(solid("settings", ready ? "settings *" : "settings", settings, ready ? "Settings (an update is ready)" : "Settings"))
      .child(outline("machine", "+ machine", () => run("mod.open", { name: "machine-add" }), "Add a machine"));
  }

  render() {
    return props()?.part === "top" ? this.top() : this.footer();
  }
}
