"use strict";

const referenceClocks = {
  internal: { reference: "内部时钟", clockFrequency: "100 MHz", externalReference: "未使用" },
  external: { reference: "外部时钟", clockFrequency: "10 MHz", externalReference: "已选用" },
};

const demoStatus = {
  ip: "192.0.2.27",
  network: "管理网口 eth0 · IPv4",
  clockSource: "internal",
  sampleRate: "4 GS/s",
  pll: "PLL 已锁定",
  clockChip: "LMK04828",
  pps: "未接入",
  activeFile: "zelda_4gsps.bit",
  dataInterfaces: {
    1: { label: "100 GbE 网口 1", address: "198.51.100.27", prefixLength: 24 },
    2: { label: "100 GbE 网口 2", address: "203.0.113.27", prefixLength: 24 },
  },
  channelOutputs: [
    { channel: 1, interfaceId: 1, enabled: true, destinationIp: "198.51.100.10", destinationPort: 50001 },
    { channel: 2, interfaceId: 1, enabled: true, destinationIp: "198.51.100.10", destinationPort: 50002 },
    { channel: 3, interfaceId: 1, enabled: true, destinationIp: "198.51.100.11", destinationPort: 50003 },
    { channel: 4, interfaceId: 1, enabled: true, destinationIp: "198.51.100.11", destinationPort: 50004 },
    { channel: 5, interfaceId: 2, enabled: false },
    { channel: 6, interfaceId: 2, enabled: false },
    { channel: 7, interfaceId: 2, enabled: false },
    { channel: 8, interfaceId: 2, enabled: false },
  ],
};

const bootStorageKey = "zelda.webui.autoBootSelection";
const manifestUrl = "../../bitstreams/bitstreams.json";
const tabs = Array.from(document.querySelectorAll("[role=tab]"));
const filters = document.querySelector("#filters");
const rowContainer = document.querySelector("#bitstream-rows");
const localFileInput = document.querySelector("#local-file");
const bootCheckboxes = document.querySelectorAll("[data-auto-boot]");

let manifest;
let selectedCatalogFile = "";
let autoBootSelection = null;

function element(tag, content, className) {
  const node = document.createElement(tag);
  if (content !== undefined) node.textContent = content;
  if (className) node.className = className;
  return node;
}

function channelCheckbox(channel, name, checked = false) {
  const input = element("input");
  input.type = "checkbox";
  input.name = name;
  input.value = channel;
  input.checked = checked;
  return input;
}

function activateTab(nextTab, focus = false) {
  for (const tab of tabs) {
    const active = tab === nextTab;
    tab.setAttribute("aria-selected", active);
    tab.tabIndex = active ? 0 : -1;
    document.getElementById(tab.getAttribute("aria-controls")).hidden = !active;
  }
  if (focus) nextTab.focus();
}

for (const [index, tab] of tabs.entries()) {
  tab.addEventListener("click", () => activateTab(tab));
  tab.addEventListener("keydown", (event) => {
    const targetIndex = {
      ArrowRight: (index + 1) % tabs.length,
      ArrowLeft: (index + tabs.length - 1) % tabs.length,
      Home: 0,
      End: tabs.length - 1,
    }[event.key];
    if (targetIndex === undefined) return;
    event.preventDefault();
    activateTab(tabs[targetIndex], true);
  });
}

function renderBoardStatus() {
  const enabled = demoStatus.channelOutputs.filter((output) => output.enabled).map((output) => output.channel);
  const status = {
    ...demoStatus,
    ...referenceClocks[demoStatus.clockSource],
    channels: enabled.length ? `CH ${enabled.join(", ")} 已使能` : "所有通道未使能",
  };
  for (const item of document.querySelectorAll("[data-status]")) {
    item.textContent = status[item.dataset.status];
  }
}

const interfaces = document.querySelector("#data-interfaces");
const ipv4Octet = "(?:25[0-5]|2[0-4][0-9]|1[0-9]{2}|[1-9]?[0-9])";
for (const [interfaceId, { label, address, prefixLength }] of Object.entries(demoStatus.dataInterfaces)) {
  const group = element("fieldset", undefined, "interface-config");
  const fields = element("div", undefined, "interface-fields");
  const addressLabel = element("label", "IPv4 地址", "field");
  const addressInput = element("input", undefined, "mono");
  addressInput.type = "text";
  addressInput.name = `ipv4-${interfaceId}`;
  addressInput.value = address;
  addressInput.pattern = `${ipv4Octet}(?:\\.${ipv4Octet}){3}`;
  addressInput.title = "请输入由四个 0–255 的数字组成的 IPv4 地址，例如 192.168.1.10。";
  addressInput.inputMode = "decimal";
  addressInput.spellcheck = false;
  addressInput.required = true;
  addressLabel.append(addressInput);

  const prefixLabel = element("label", "前缀长度", "field");
  const prefixInput = element("input", undefined, "mono");
  prefixInput.type = "number";
  prefixInput.name = `prefix-${interfaceId}`;
  prefixInput.value = prefixLength;
  prefixInput.min = 0;
  prefixInput.max = 32;
  prefixInput.step = 1;
  prefixInput.required = true;
  prefixLabel.append(prefixInput);

  fields.append(addressLabel, prefixLabel);
  group.append(element("legend", label), fields);
  interfaces.append(group);
}

const channelRows = document.querySelector("#channel-outputs");
for (const output of demoStatus.channelOutputs) {
  const channel = element("th", `CH ${output.channel}`, "mono");
  channel.scope = "row";

  const enabled = channelCheckbox(output.channel, "enabledChannels", output.enabled);
  enabled.setAttribute("aria-label", `使能 CH ${output.channel}`);

  const port = element("select");
  port.name = `port-${output.channel}`;
  port.setAttribute("aria-label", `CH ${output.channel} 发送网口`);
  for (const [interfaceId, { label }] of Object.entries(demoStatus.dataInterfaces)) {
    port.add(new Option(label, interfaceId));
  }
  port.value = output.interfaceId;

  const row = element("tr");
  row.append(channel);
  row.insertCell().append(enabled);
  row.insertCell().append(port);
  row.append(
    element("td", output.destinationIp ?? "—", "mono"),
    element("td", output.destinationPort ?? "—", "mono"),
  );
  channelRows.append(row);
}

const plConfig = document.querySelector("#pl-config");
const plConfigResult = document.querySelector("#pl-config-result");
document.querySelector("#pl-clock").value = demoStatus.clockSource;
plConfig.addEventListener("input", () => {
  plConfigResult.textContent = "配置待应用。";
});
plConfig.addEventListener("submit", (event) => {
  event.preventDefault();
  const values = new FormData(plConfig);
  demoStatus.clockSource = values.get("clockSource");
  for (const [interfaceId, dataInterface] of Object.entries(demoStatus.dataInterfaces)) {
    dataInterface.address = values.get(`ipv4-${interfaceId}`);
    dataInterface.prefixLength = Number(values.get(`prefix-${interfaceId}`));
  }
  const enabled = new Set(values.getAll("enabledChannels").map(Number));
  for (const output of demoStatus.channelOutputs) {
    output.enabled = enabled.has(output.channel);
    output.interfaceId = Number(values.get(`port-${output.channel}`));
  }
  renderBoardStatus();
  plConfigResult.textContent = "已应用演示配置，仅在当前页面生效。";
});
renderBoardStatus();

function showBootStorageError() {
  for (const note of document.querySelectorAll("[data-boot-note]")) {
    note.textContent = "浏览器无法保存上电设置，此次更改仅在当前页面有效。";
  }
}

function bootCandidate(source) {
  if (source === "catalog") {
    return selectedCatalogFile ? { source, name: selectedCatalogFile } : null;
  }

  const file = localFileInput.files[0];
  return file ? { source, name: file.name, size: file.size, lastModified: file.lastModified } : null;
}

function showAutoBoot() {
  let filename = autoBootSelection?.name || "未设置";
  if (autoBootSelection?.source === "local") {
    filename += "（本地文件）";
  } else if (autoBootSelection && manifest && !manifest.bitstreams.some(({ file }) => file === filename)) {
    filename += "（清单中无此文件）";
  }
  document.querySelector("#boot-file").textContent = filename;

  for (const checkbox of bootCheckboxes) {
    const candidate = bootCandidate(checkbox.dataset.autoBoot);
    checkbox.disabled = !candidate;
    checkbox.checked = Boolean(candidate && autoBootSelection &&
      candidate.source === autoBootSelection.source && candidate.name === autoBootSelection.name &&
      candidate.size === autoBootSelection.size && candidate.lastModified === autoBootSelection.lastModified);
  }
}

try {
  const savedSelection = localStorage.getItem(bootStorageKey);
  const legacyFile = localStorage.getItem("zelda.webui.autoBootFile");
  autoBootSelection = savedSelection === null && legacyFile ? { source: "catalog", name: legacyFile } : JSON.parse(savedSelection);
} catch {
  showBootStorageError();
}
showAutoBoot();

for (const checkbox of bootCheckboxes) {
  checkbox.addEventListener("change", () => {
    const candidate = bootCandidate(checkbox.dataset.autoBoot);
    if (!candidate) return;
    autoBootSelection = checkbox.checked ? candidate : null;
    try {
      localStorage.setItem(bootStorageKey, JSON.stringify(autoBootSelection));
    } catch {
      showBootStorageError();
    }
    showAutoBoot();
  });
}

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function validValue(field, value) {
  if (value == null) return true;

  switch (field.type) {
    case "channels":
      return Array.isArray(value) && new Set(value).size === value.length &&
        value.every((channel) => Number.isInteger(channel) && channel >= 1 && channel <= field.count);
    case "enum":
      return typeof value === "string" && Object.hasOwn(field.options, value);
    case "number":
      return Number.isFinite(value);
    case "boolean":
      return typeof value === "boolean";
    case "text":
      return typeof value === "string";
    default:
      return false;
  }
}

function validateManifest(data) {
  if (!Array.isArray(data?.fields) || !Array.isArray(data?.bitstreams)) {
    throw new Error("清单必须包含 fields 和 bitstreams 数组。");
  }

  const keys = new Set();
  for (const field of data.fields) {
    if (typeof field?.key !== "string" || !field.key.trim() || keys.has(field.key) ||
        typeof field.label !== "string" || !field.label.trim() ||
        !["channels", "enum", "number", "boolean", "text"].includes(field.type)) {
      throw new Error("字段定义的名称、标签或类型无效。");
    }
    if (field.type === "channels" && (!Number.isInteger(field.count) || field.count < 1)) {
      throw new Error(`字段 ${field.key} 需要正整数 count。`);
    }
    if (field.type === "enum" && (!isObject(field.options) || Object.values(field.options).some((label) => typeof label !== "string"))) {
      throw new Error(`字段 ${field.key} 需要有效的枚举选项。`);
    }
    keys.add(field.key);
  }

  const files = new Set();
  for (const entry of data.bitstreams) {
    if (typeof entry?.file !== "string" || !entry.file.trim() || files.has(entry.file) || !isObject(entry.parameters)) {
      throw new Error("比特流条目需要唯一的文件名和 parameters 对象。");
    }
    for (const field of data.fields) {
      const value = parameter(entry, field);
      if (!validValue(field, value)) throw new Error(`${entry.file} 的 ${field.key} 参数无效。`);
    }
    files.add(entry.file);
  }
}

function parameter(entry, field) {
  return Object.hasOwn(entry.parameters, field.key) ? entry.parameters[field.key] : undefined;
}

function formatValue(field, value) {
  if (value == null) return "—";
  switch (field.type) {
    case "channels":
      return value.length ? `CH ${[...value].sort((a, b) => a - b).join(", ")}` : "未使能";
    case "enum":
      return field.options[value];
    case "boolean":
      return value ? "是" : "否";
    default:
      return field.unit ? `${value} ${field.unit}` : String(value);
  }
}

function buildChannelFilter(field) {
  const group = element("fieldset", undefined, "channel-filter");
  const options = element("div", undefined, "channel-options");
  const hint = element("p", "显示包含所有已选通道的文件。留空时显示所有组合。", "small-note");
  hint.id = `channel-hint-${manifest.fields.indexOf(field)}`;
  group.setAttribute("aria-describedby", hint.id);

  for (let channel = 1; channel <= field.count; channel += 1) {
    const label = element("label", undefined, "channel-option");
    label.append(channelCheckbox(channel, field.key), `CH ${channel}`);
    options.append(label);
  }
  group.append(element("legend", field.label), options, hint);
  document.querySelector("#channel-filters").append(group);
}

function buildSelectFilter(field) {
  const label = element("label", field.label, "field");
  const select = element("select");
  select.name = field.key;
  select.add(new Option("全部", ""));

  const values = [...new Set(manifest.bitstreams.map((entry) => parameter(entry, field)).filter((value) => value != null))];
  if (field.type === "number") values.sort((a, b) => a - b);
  for (const value of values) {
    select.add(new Option(formatValue(field, value), JSON.stringify(value)));
  }
  label.append(select);
  document.querySelector("#select-filters").append(label);
}

function matchingEntries() {
  const inputs = new FormData(filters);
  const criteria = manifest.fields.filter((field) => field.filter === true).flatMap((field) => {
    if (field.type === "channels") {
      const channels = inputs.getAll(field.key).map(Number);
      return channels.length ? [{ field, channels }] : [];
    }
    const choice = inputs.get(field.key);
    return choice ? [{ field, value: JSON.parse(choice) }] : [];
  });

  return manifest.bitstreams.filter((entry) => criteria.every(({ field, channels, value }) => {
    const actual = parameter(entry, field);
    if (field.type !== "channels") return actual === value;
    return Array.isArray(actual) && channels.every((channel) => actual.includes(channel));
  }));
}

function markSelectedRow() {
  for (const button of rowContainer.querySelectorAll("button[data-file]")) {
    const selected = button.dataset.file === selectedCatalogFile;
    button.setAttribute("aria-pressed", selected);
    button.textContent = selected ? "已选中" : "选择";
    button.closest("tr").toggleAttribute("data-selected", selected);
  }
}

function renderCatalog() {
  const entries = matchingEntries();
  const fileLabel = manifest.demo === true ? "个演示文件" : "个文件";
  document.querySelector("#result-count").textContent = `${entries.length} ${fileLabel}`;
  rowContainer.replaceChildren();

  for (const entry of entries) {
    const row = element("tr");
    row.append(element("td", entry.file, "mono"));
    for (const field of manifest.fields) {
      row.append(element("td", formatValue(field, parameter(entry, field))));
    }
    const button = element("button", "选择", "button");
    button.type = "button";
    button.dataset.file = entry.file;
    button.setAttribute("aria-label", `选择 ${entry.file}`);
    button.addEventListener("click", () => selectCatalogFile(selectedCatalogFile === entry.file ? "" : entry.file));
    row.insertCell().append(button);
    rowContainer.append(row);
  }

  if (!entries.length) {
    const cell = rowContainer.insertRow().insertCell();
    cell.className = "table-empty";
    cell.colSpan = manifest.fields.length + 2;
    cell.textContent = manifest.bitstreams.length ? "没有匹配的文件，请调整筛选条件。" : "比特流清单为空。";
  }
  markSelectedRow();
}

function selectCatalogFile(filename) {
  selectedCatalogFile = filename;
  document.querySelector("#catalog-selection").textContent = filename ? `已选中 ${filename}` : "未选择比特流文件";
  markSelectedRow();
  showAutoBoot();
}

function showManifest(data) {
  manifest = data;
  const filterFields = data.fields.filter((field) => field.filter === true);
  for (const field of filterFields) {
    if (field.type === "channels") buildChannelFilter(field);
    else buildSelectFilter(field);
  }
  filters.hidden = !filterFields.length || !data.bitstreams.length;

  const headings = ["文件名", ...data.fields.map((field) => field.label), "选择"];
  const headingRow = document.querySelector("#bitstream-headings");
  for (const label of headings) {
    const heading = element("th", label);
    heading.scope = "col";
    headingRow.append(heading);
  }

  document.querySelector("#catalog-message").hidden = true;
  document.querySelector("#result-count").hidden = false;
  document.querySelector("#catalog-table").hidden = false;
  document.querySelector("#catalog-actions").hidden = !data.bitstreams.length;

  renderCatalog();
  selectCatalogFile("");
}

async function loadManifest() {
  try {
    if (location.protocol === "file:") {
      throw new Error("请通过 HTTP 打开网页，并将 Zelda 目录设为服务根目录。");
    }
    const response = await fetch(manifestUrl, { cache: "no-cache" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    validateManifest(data);
    showManifest(data);
  } catch (error) {
    document.querySelector("#catalog-message").textContent = `无法读取 bitstreams.json。${error.message}`;
  }
}

filters.addEventListener("change", renderCatalog);
document.querySelector("#reset-filters").addEventListener("click", () => {
  filters.reset();
  renderCatalog();
});
localFileInput.addEventListener("change", showAutoBoot);
loadManifest();
