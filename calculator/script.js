const expressionEl = document.getElementById("expression");
const resultEl = document.getElementById("result");
const keypad = document.getElementById("keypad");
const historyList = document.getElementById("historyList");
const historyPanel = document.getElementById("historyPanel");
const overlay = document.getElementById("overlay");
const memoryIndicator = document.getElementById("memoryIndicator");
const calculator = document.querySelector(".calculator");
const scientificToggle = document.getElementById("scientificToggle");
const scientificKeys = document.getElementById("scientificKeys");

let expression = "";
let angleMode = "DEG";
let memory = Number(localStorage.getItem("novacalc-memory")) || 0;
let history = JSON.parse(localStorage.getItem("novacalc-history") || "[]");
let justCalculated = false;

class CalculatorParser {
  constructor(input, mode) {
    this.tokens = this.tokenize(input);
    this.position = 0;
    this.mode = mode;
  }

  tokenize(input) {
    const source = input.replaceAll("×", "*").replaceAll("÷", "/").replaceAll("−", "-");
    const tokens = [];
    let index = 0;

    while (index < source.length) {
      const rest = source.slice(index);
      const number = rest.match(/^(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/i);
      const word = rest.match(/^(sin|cos|tan|log|ln|sqrt|pi|e)/i);

      if (/^\s/.test(rest)) {
        index += 1;
      } else if (number) {
        tokens.push({ type: "number", value: Number(number[0]) });
        index += number[0].length;
      } else if (word) {
        tokens.push({ type: "word", value: word[0].toLowerCase() });
        index += word[0].length;
      } else if ("+-*/^()%!".includes(source[index])) {
        tokens.push({ type: "symbol", value: source[index] });
        index += 1;
      } else if (source[index] === "π") {
        tokens.push({ type: "word", value: "pi" });
        index += 1;
      } else {
        throw new Error("Invalid character");
      }
    }
    return tokens;
  }

  parse() {
    if (!this.tokens.length) return 0;
    const value = this.parseExpression();
    if (this.position !== this.tokens.length) throw new Error("Incomplete expression");
    if (!Number.isFinite(value)) throw new Error("Math error");
    return value;
  }

  peek(value) {
    const token = this.tokens[this.position];
    return token && (value === undefined || token.value === value);
  }

  consume(value) {
    if (!this.peek(value)) throw new Error("Unexpected token");
    return this.tokens[this.position++];
  }

  parseExpression() {
    let value = this.parseTerm();
    while (this.peek("+") || this.peek("-")) {
      const operator = this.consume().value;
      const next = this.parseTerm();
      value = operator === "+" ? value + next : value - next;
    }
    return value;
  }

  parseTerm() {
    let value = this.parsePower();
    while (this.peek("*") || this.peek("/") || this.isImplicitMultiplication()) {
      if (this.peek("*") || this.peek("/")) {
        const operator = this.consume().value;
        const next = this.parsePower();
        value = operator === "*" ? value * next : value / next;
      } else {
        value *= this.parsePower();
      }
    }
    return value;
  }

  isImplicitMultiplication() {
    const token = this.tokens[this.position];
    return Boolean(token && (token.type === "number" || token.type === "word" || token.value === "("));
  }

  parsePower() {
    let value = this.parseUnary();
    if (this.peek("^")) {
      this.consume("^");
      value **= this.parsePower();
    }
    return value;
  }

  parseUnary() {
    if (this.peek("+")) {
      this.consume("+");
      return this.parseUnary();
    }
    if (this.peek("-")) {
      this.consume("-");
      return -this.parseUnary();
    }
    return this.parsePostfix();
  }

  parsePostfix() {
    let value = this.parsePrimary();
    while (this.peek("!") || this.peek("%")) {
      if (this.peek("!")) {
        this.consume("!");
        value = this.factorial(value);
      } else {
        this.consume("%");
        value /= 100;
      }
    }
    return value;
  }

  parsePrimary() {
    const token = this.tokens[this.position];
    if (!token) throw new Error("Incomplete expression");

    if (token.type === "number") {
      this.position += 1;
      return token.value;
    }

    if (token.type === "word") {
      this.position += 1;
      if (token.value === "pi") return Math.PI;
      if (token.value === "e") return Math.E;
      this.consume("(");
      const argument = this.parseExpression();
      this.consume(")");
      return this.applyFunction(token.value, argument);
    }

    if (this.peek("(")) {
      this.consume("(");
      const value = this.parseExpression();
      this.consume(")");
      return value;
    }

    throw new Error("Unexpected token");
  }

  applyFunction(name, value) {
    const angle = this.mode === "DEG" ? value * Math.PI / 180 : value;
    const functions = {
      sin: () => Math.sin(angle),
      cos: () => Math.cos(angle),
      tan: () => Math.tan(angle),
      log: () => Math.log10(value),
      ln: () => Math.log(value),
      sqrt: () => Math.sqrt(value)
    };
    return functions[name]();
  }

  factorial(value) {
    if (value < 0 || !Number.isInteger(value) || value > 170) throw new Error("Invalid factorial");
    let total = 1;
    for (let number = 2; number <= value; number += 1) total *= number;
    return total;
  }
}

function calculate(value = expression) {
  return new CalculatorParser(value, angleMode).parse();
}

function formatNumber(value) {
  if (Math.abs(value) < 1e-12) value = 0;
  if (Math.abs(value) >= 1e12 || (Math.abs(value) > 0 && Math.abs(value) < 1e-8)) {
    return value.toExponential(8).replace(/\.?0+e/, "e");
  }
  return Number(value.toPrecision(12)).toLocaleString("en-US", {
    useGrouping: false,
    maximumFractionDigits: 10
  });
}

function updateDisplay() {
  expressionEl.textContent = expression || "0";
  if (!expression) {
    resultEl.textContent = "0";
    return;
  }
  try {
    resultEl.textContent = formatNumber(calculate());
    resultEl.classList.remove("error");
  } catch {
    resultEl.textContent = "—";
  }
}

function appendValue(value) {
  const isNumberLike = /^[\d.πe(]$/.test(value);
  if (justCalculated && isNumberLike) expression = "";
  justCalculated = false;

  if (value === ".") {
    const currentNumber = expression.split(/[+\−×÷^()%]/).pop();
    if (currentNumber.includes(".")) return;
    if (!currentNumber) value = "0.";
  }

  if ("+−×÷^".includes(value)) {
    if (!expression && value !== "−") return;
    expression = expression.replace(/[+\−×÷^]+$/, "");
  }

  expression += value;
  updateDisplay();
}

function commitCalculation() {
  if (!expression) return;
  try {
    const value = formatNumber(calculate());
    history.unshift({ expression, result: value });
    history = history.slice(0, 30);
    localStorage.setItem("novacalc-history", JSON.stringify(history));
    expression = value;
    justCalculated = true;
    renderHistory();
    updateDisplay();
  } catch {
    resultEl.textContent = "Error";
    resultEl.classList.add("error");
  }
}

function runAction(action) {
  switch (action) {
    case "clear":
      expression = "";
      justCalculated = false;
      break;
    case "backspace":
      expression = expression.slice(0, -1);
      justCalculated = false;
      break;
    case "equals":
      commitCalculation();
      return;
    case "square":
      if (expression) expression = `(${expression})^2`;
      break;
    case "power":
      appendValue("^");
      return;
    case "sqrt":
      expression += "sqrt(";
      break;
    case "factorial":
      if (expression) expression += "!";
      break;
    case "inverse":
      if (expression) expression = `1/(${expression})`;
      break;
    case "sign":
      if (expression) expression = expression.startsWith("−(") ? expression.slice(2, -1) : `−(${expression})`;
      break;
    case "memory-clear":
      memory = 0;
      saveMemory();
      break;
    case "memory-recall":
      appendValue(formatNumber(memory));
      return;
    case "memory-add":
    case "memory-subtract":
      try {
        const value = calculate();
        memory += action === "memory-add" ? value : -value;
        saveMemory();
      } catch {
        return;
      }
      break;
  }
  updateDisplay();
}

function saveMemory() {
  localStorage.setItem("novacalc-memory", String(memory));
  memoryIndicator.classList.toggle("visible", memory !== 0);
}

function renderHistory() {
  if (!history.length) {
    historyList.innerHTML = '<div class="history-empty">No calculations yet.<br>Your results will appear here.</div>';
    return;
  }
  historyList.innerHTML = history.map((item, index) => `
    <button class="history-item" type="button" data-history="${index}">
      <span class="history-expression">${escapeHtml(item.expression)}</span>
      <span class="history-result">= ${escapeHtml(item.result)}</span>
    </button>
  `).join("");
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;"
  })[character]);
}

function toggleHistory(open) {
  historyPanel.classList.toggle("open", open);
  overlay.classList.toggle("open", open);
}

scientificToggle.addEventListener("click", () => {
  const isOpen = calculator.classList.toggle("scientific-mode");
  scientificToggle.classList.toggle("active", isOpen);
  scientificToggle.setAttribute("aria-expanded", String(isOpen));
  scientificKeys.setAttribute("aria-hidden", String(!isOpen));
  scientificToggle.querySelector(".toggle-label").textContent = isOpen ? "Basic mode" : "Scientific";
});

keypad.addEventListener("click", event => {
  const button = event.target.closest("button");
  if (!button) return;
  if (button.dataset.value) appendValue(button.dataset.value);
  if (button.dataset.fn) {
    if (justCalculated) expression = "";
    expression += `${button.dataset.fn}(`;
    justCalculated = false;
    updateDisplay();
  }
  if (button.dataset.action) runAction(button.dataset.action);
});

document.querySelectorAll(".angle-option").forEach(button => {
  button.addEventListener("click", () => {
    angleMode = button.dataset.angle;
    document.querySelectorAll(".angle-option").forEach(option => option.classList.toggle("active", option === button));
    updateDisplay();
  });
});

historyList.addEventListener("click", event => {
  const item = event.target.closest("[data-history]");
  if (!item) return;
  expression = history[Number(item.dataset.history)].expression;
  justCalculated = false;
  updateDisplay();
  toggleHistory(false);
});

document.getElementById("clearHistory").addEventListener("click", () => {
  history = [];
  localStorage.removeItem("novacalc-history");
  renderHistory();
});

document.getElementById("themeToggle").addEventListener("click", () => {
  document.body.classList.toggle("light");
  const isLight = document.body.classList.contains("light");
  document.querySelector(".theme-icon").textContent = isLight ? "☀" : "☾";
  document.querySelector('meta[name="theme-color"]').content = isLight ? "#f6eee5" : "#050505";
  localStorage.setItem("calc-theme", isLight ? "light" : "dark");
});

document.getElementById("historyToggle").addEventListener("click", () => toggleHistory(true));
document.getElementById("closeHistory").addEventListener("click", () => toggleHistory(false));
overlay.addEventListener("click", () => toggleHistory(false));

document.addEventListener("keydown", event => {
  if (/^\d$/.test(event.key) || ["+", "-", "*", "/", "^", "%", "(", ")", "."].includes(event.key)) {
    const map = { "*": "×", "/": "÷", "-": "−" };
    appendValue(map[event.key] || event.key);
    event.preventDefault();
  } else if (event.key === "Enter" || event.key === "=") {
    commitCalculation();
    event.preventDefault();
  } else if (event.key === "Backspace") {
    runAction("backspace");
  } else if (event.key === "Escape" || event.key === "Delete") {
    runAction("clear");
  }
});

const isLightTheme = localStorage.getItem("calc-theme") !== "dark";
document.body.classList.toggle("light", isLightTheme);
document.querySelector(".theme-icon").textContent = isLightTheme ? "☀" : "☾";
document.querySelector('meta[name="theme-color"]').content = isLightTheme ? "#f6eee5" : "#050505";

saveMemory();
renderHistory();
updateDisplay();
