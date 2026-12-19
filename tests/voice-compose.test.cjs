const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const popup = fs.readFileSync(path.join(__dirname, "..", "popup.js"), "utf8");
const fillCode = popup.slice(popup.indexOf("async function fillVoice("), popup.indexOf("function readLead("));

class Input {
  constructor(tag, attributes, value = "") {
    this.tag = tag;
    this.attributes = attributes;
    this.text = value;
    this.placeholder = attributes.placeholder;
    this.disabled = false;
    this.readOnly = false;
    this.visible = true;
  }
  get value() { return this.text; }
  set value(value) { this.text = value; }
  getClientRects() { return this.visible ? [1] : []; }
  dispatchEvent() {}
  focus() {}
}
function compose(attributes, {draftValue = "", recipientValue = ""} = {}) {
  const recipient = new Input("input", {
    "aria-label": "Type a name or phone number", placeholder: "Type a name or phone number"
  }, recipientValue);
  const draft = new Input("textarea", attributes, draftValue);
  const elements = [recipient, draft];
  const document = {
    querySelectorAll(selector) {
      return elements.filter(element => selector.split(",").some(part => {
        const tag = part.trim().match(/^[a-z]+/)[0];
        const attributes = [...part.matchAll(/\[([\w-]+)="([^"]*)"\]/g)];
        return element.tag === tag && attributes.every(([, key, value]) => element.attributes[key] === value);
      }));
    }
  };
  const context = {
    document, location: {pathname: "/u/0/messages"},
    HTMLInputElement: Input, HTMLTextAreaElement: Input, Event
  };
  return {recipient, draft, fill: () => vm.runInNewContext(
    fillCode + '\nfillVoice("+16025550100", "Sample draft")', context
  )};
}

for (const attributes of [
  {placeholder: "Text message", "aria-label": "Text message"},
  {placeholder: "Type a message"},
  {"aria-label": "Text message"}
]) {
  test("Prepare text supports " + JSON.stringify(attributes), async () => {
    const page = compose(attributes);
    const result = await page.fill();
    assert.equal(page.recipient.value, "+16025550100");
    assert.equal(page.draft.value, "Sample draft");
    assert.match(result, /review the draft/);
  });
}
test("Prepare text preserves a different recipient and an existing draft", async () => {
  for (const options of [{draftValue: "Existing draft"}, {recipientValue: "+16025550101"}]) {
    const page = compose({placeholder: "Text message"}, options);
    const originalRecipient = page.recipient.value;
    const originalDraft = page.draft.value;
    assert.match(await page.fill(), /blank new message/);
    assert.equal(page.recipient.value, originalRecipient);
    assert.equal(page.draft.value, originalDraft);
  }
});
