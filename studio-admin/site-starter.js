import { tag } from "../assets/studio/model.js";

export function starterForm(site, sections, initial = {}) {
  const details = tag("details");
  details.append(tag("summary", "Generate a website starter"));
  details.append(
    tag(
      "p",
      "Build an editable one-page HTML file from this website’s own branding and section structure. Download fields.js below and put both files in the same hosting directory, then verify its adapter in Studio.",
    ),
  );
  const form = tag("form", null, "web-form");
  details.append(form);
  function field(label, value, multi = false) {
    const wrapper = tag("label", label),
      input = tag(multi ? "textarea" : "input");
    input.value = value;
    input.maxLength = multi ? 6000 : 200;
    wrapper.append(input);
    form.append(wrapper);
    return input;
  }
  const headline = field("Homepage headline", site.name),
    intro = field("Introduction", initial.introduction || "", true);
  const blocks = sections.map((name) => ({
    title: field("Section heading", name),
    copy: field(name + " content", "", true),
  }));
  const download = tag("button", "Download index.html");
  form.append(download);
  function generate() {
    const doc = document.implementation.createHTMLDocument(site.name);
    doc.documentElement.lang = "en-AU";
    const viewport = tag("meta");
    viewport.name = "viewport";
    viewport.content = "width=device-width, initial-scale=1";
    doc.head.prepend(viewport);
    const accent = /^#[\da-f]{6}$/i.test(site.design?.accent)
      ? site.design.accent
      : "#954522";
    const font =
      site.design?.typeface === "Georgia"
        ? "Georgia,serif"
        : "system-ui,sans-serif";
    const css = tag(
      "style",
      "body{font:1.12rem/1.65 " +
        font +
        ";color:#282624;background:#faf9f6;margin:0}main,header,nav{max-width:60rem;margin:auto;padding:2rem clamp(1rem,4vw,3rem)}header{border-top:.5rem solid " +
        accent +
        "}h1{font-size:clamp(2.8rem,9vw,6rem);letter-spacing:-.06em;line-height:1.05}section{border-top:1px solid #bbb;padding:2rem 0}p{white-space:pre-wrap}nav{display:flex;flex-wrap:wrap;gap:1rem}a{color:inherit}",
    );
    doc.head.append(css);
    const editable = (type, value, key) => {
      const node = tag(type, value);
      node.dataset.studioKey = key;
      node.dataset.studioLabel = key;
      return node;
    };
    const head = tag("header");
    head.append(
      tag("small", site.name),
      editable("h1", headline.value, "home.heading"),
      editable("p", intro.value, "home.intro"),
    );
    const nav = tag("nav"),
      main = tag("main");
    doc.body.append(head, nav, main);
    blocks.forEach(({ title, copy }, i) => {
      const s = tag("section");
      s.id = "section-" + (i + 1);
      s.append(
        editable("h2", title.value, s.id + ".title"),
        editable("p", copy.value, s.id + ".copy"),
      );
      main.append(s);
      const a = tag("a", title.value);
      a.href = "#" + s.id;
      nav.append(a);
    });
    if (site.domain && /^[a-f0-9-]{36}$/i.test(site.id)) {
      const origin = new URL(site.domain).origin,
        script = tag("script");
      script.type = "module";
      script.textContent =
        "import {connectWebsite} from './fields.js'; if(location.origin===" +
        JSON.stringify(origin) +
        ") await connectWebsite({site:" +
        JSON.stringify(site.id) +
        ",pages:[location.pathname]});";
      doc.body.append(script);
    }
    return "<!doctype html>\n" + doc.documentElement.outerHTML;
  }
  const preview = tag("button", "Preview draft");
  preview.type = "button";
  form.insertBefore(preview, download);
  const frame = tag("iframe");
  frame.hidden = true;
  frame.title = site.name + " starter preview";
  frame.setAttribute("sandbox", "");
  frame.style.cssText = "width:100%;height:55vh;border:0";
  details.append(frame);
  preview.onclick = () => {
    frame.srcdoc = generate();
    frame.hidden = false;
  };
  form.onsubmit = (event) => {
    event.preventDefault();
    const url = URL.createObjectURL(
      new Blob([generate()], { type: "text/html" }),
    );
    const a = tag("a");
    a.download = "index.html";
    a.href = url;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return details;
}
