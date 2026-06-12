const app = document.querySelector("#app");

init();

async function init() {
  try {
    const response = await fetch("./content.md");

    if (!response.ok) {
      throw new Error(`Content load failed: ${response.status}`);
    }

    const markdown = await response.text();
    const documentData = parseDocument(markdown);
    app.innerHTML = renderPage(documentData);
    bindLeadForm();
  } catch (error) {
    app.innerHTML = `
      <section class="loading-state" aria-live="assertive">
        <p>Не удалось загрузить текст лендинга.</p>
      </section>
    `;
    console.error(error);
  }
}

function parseDocument(markdown) {
  const lines = markdown.replace(/\r\n/g, "\n").trimEnd().split("\n");
  const titleLine = lines.find((line) => line.startsWith("# "));
  const title = titleLine ? titleLine.replace(/^#\s+/, "").trim() : "";
  const sections = [];
  let current = null;

  for (const rawLine of lines) {
    const line = rawLine.trimEnd();

    if (line.startsWith("# ") || line.trim() === "---") {
      continue;
    }

    if (line.startsWith("## ")) {
      if (current) {
        current.lines = trimOuterBlankLines(current.lines);
        sections.push(current);
      }

      current = {
        title: line.replace(/^##\s+/, "").trim(),
        lines: [],
      };
      continue;
    }

    if (current) {
      current.lines.push(line);
    }
  }

  if (current) {
    current.lines = trimOuterBlankLines(current.lines);
    sections.push(current);
  }

  return { title, sections };
}

function renderPage(documentData) {
  const [hero, metrics, ...restSections] = documentData.sections;
  const renderedSections = restSections
    .map((section, index) => {
      if (section.title === "Вопросы, которые часто задают") {
        return renderFaqSection(section, index);
      }

      if (section.title === "Оставьте контакт — станьте первым") {
        return renderLeadSection(section);
      }

      return renderGenericSection(section, index);
    })
    .join("");

  return `
    ${renderHeroSection(documentData.title, hero)}
    ${metrics ? renderMetricsSection(metrics) : ""}
    ${renderedSections}
  `;
}

function renderHeroSection(documentTitle, section) {
  const ctas = section.lines.filter(isButtonLine).map(extractButtonText);
  const body = section.lines.find((line) => line.trim() && !isButtonLine(line));

  return `
    <section class="hero-section" id="top">
      <div class="hero-inner">
        <div class="hero-copy">
          <p class="kicker">${renderInline(documentTitle)}</p>
          <h1>${renderInline(section.title)}</h1>
          ${body ? `<p>${renderInline(body)}</p>` : ""}
          <div class="button-row">
            ${ctas
              .map((text, index) => {
                const variant = index === 0 ? "" : " secondary";
                return `<a class="button-link${variant}" href="#lead">${renderInline(text)}</a>`;
              })
              .join("")}
          </div>
        </div>
      </div>
    </section>
  `;
}

function renderMetricsSection(section) {
  const items = section.lines
    .filter((line) => line.trim().startsWith("- "))
    .map((line) => line.replace(/^-\s+/, "").trim())
    .map((line) => {
      const match = line.match(/^\*\*(.+?)\*\*\s+—\s+(.+)$/);

      if (!match) {
        return { value: line, label: "" };
      }

      return { value: match[1], label: match[2] };
    });

  const note = section.lines.find((line) => line.trim().startsWith("*"));

  return `
    <section class="paper-section">
      <div class="section-inner">
        <header class="section-header">
          <h2>${renderInline(section.title)}</h2>
        </header>
        <div class="metric-grid">
          ${items
            .map(
              (item) => `
                <article class="metric-card">
                  <strong>${renderInline(item.value)}</strong>
                  <span>${renderInline(item.label)}</span>
                </article>
              `,
            )
            .join("")}
        </div>
        ${note ? `<p class="note">${renderInline(stripWrappingAsterisk(note.trim()))}</p>` : ""}
      </div>
    </section>
  `;
}

function renderGenericSection(section, index) {
  const hasTable = section.lines.some((line) => line.trim().startsWith("|"));
  const tone = index % 2 === 0 ? " alt" : "";

  return `
    <section class="paper-section${tone}">
      <div class="section-inner">
        <header class="section-header">
          <h2>${renderInline(section.title)}</h2>
        </header>
        <div class="paper-flow${hasTable ? " wide" : ""}">
          ${renderBlocks(section.lines)}
        </div>
      </div>
    </section>
  `;
}

function renderFaqSection(section, index) {
  const tone = index % 2 === 0 ? " alt" : "";
  const items = [];
  let current = null;

  for (const line of section.lines) {
    const question = line.trim().match(/^\*\*(.+)\*\*$/);

    if (question) {
      if (current) {
        current.answer = trimOuterBlankLines(current.answer);
        items.push(current);
      }

      current = { question: question[1], answer: [] };
      continue;
    }

    if (current) {
      current.answer.push(line);
    }
  }

  if (current) {
    current.answer = trimOuterBlankLines(current.answer);
    items.push(current);
  }

  return `
    <section class="paper-section${tone}">
      <div class="section-inner">
        <header class="section-header">
          <h2>${renderInline(section.title)}</h2>
        </header>
        <div class="faq-list">
          ${items
            .map(
              (item, index) => `
                <details class="faq-item" ${index === 0 ? "open" : ""}>
                  <summary>${renderInline(item.question)}</summary>
                  <div class="faq-answer">
                    ${renderBlocks(item.answer)}
                  </div>
                </details>
              `,
            )
            .join("")}
        </div>
      </div>
    </section>
  `;
}

function renderLeadSection(section) {
  const quote = section.lines.find((line) => line.trim().startsWith("«"));
  const cite = section.lines.find((line) => line.trim().startsWith("— "));
  const fields = section.lines.filter(isFieldLine).map(extractFieldText);
  const button = section.lines.find(isButtonLine);
  const copyright = section.lines.find((line) => line.trim().startsWith("©"));
  const paragraphs = section.lines.filter((line) => {
    const trimmed = line.trim();
    return (
      trimmed &&
      trimmed !== quote &&
      trimmed !== cite &&
      trimmed !== copyright &&
      !isFieldLine(trimmed) &&
      !isButtonLine(trimmed)
    );
  });
  const intro = paragraphs[0] || "";
  const formNote = paragraphs[1] || "";

  return `
    <section class="lead-section" id="lead">
      <div class="section-inner">
        <div class="lead-copy">
          <h2>${renderInline(section.title)}</h2>
          ${
            quote
              ? `
                <figure class="quote">
                  <p>${renderInline(quote)}</p>
                  ${cite ? `<cite>${renderInline(cite)}</cite>` : ""}
                </figure>
              `
              : ""
          }
          ${intro ? `<p>${renderInline(intro)}</p>` : ""}
          ${copyright ? `<p class="footer-line">${renderInline(copyright)}</p>` : ""}
        </div>
        <form class="form-card" aria-label="${renderInline(section.title)}">
          ${fields.map(renderField).join("")}
          ${
            button
              ? `<button type="submit">${renderInline(extractButtonText(button))}</button>`
              : ""
          }
          ${formNote ? `<p class="form-note" aria-live="polite">${renderInline(formNote)}</p>` : ""}
        </form>
      </div>
    </section>
  `;
}

function renderField(label, index) {
  const fieldId = `lead-${index}`;
  const isPhone = label.toLowerCase().includes("телефон");
  const isOptional = label.toLowerCase().includes("опционально");

  return `
    <div class="field">
      <label for="${fieldId}">${renderInline(label)}</label>
      <input
        id="${fieldId}"
        name="${escapeAttribute(label)}"
        type="${isPhone ? "tel" : "text"}"
        ${isOptional ? "" : "required"}
      />
    </div>
  `;
}

function renderBlocks(lines) {
  let html = "";
  let index = 0;

  while (index < lines.length) {
    const rawLine = lines[index];
    const line = rawLine.trim();

    if (!line) {
      index += 1;
      continue;
    }

    if (line.startsWith("#### ")) {
      html += `<h4>${renderInline(line.replace(/^####\s+/, ""))}</h4>`;
      index += 1;
      continue;
    }

    if (line.startsWith("### ")) {
      html += `<h3>${renderInline(line.replace(/^###\s+/, ""))}</h3>`;
      index += 1;
      continue;
    }

    if (line.startsWith(">")) {
      const quoteLines = [];

      while (index < lines.length && lines[index].trim().startsWith(">")) {
        quoteLines.push(lines[index].replace(/^>\s?/, ""));
        index += 1;
      }

      html += `<blockquote>${renderBlocks(quoteLines)}</blockquote>`;
      continue;
    }

    if (line.startsWith("|")) {
      const tableLines = [];

      while (index < lines.length && lines[index].trim().startsWith("|")) {
        tableLines.push(lines[index].trim());
        index += 1;
      }

      html += renderTable(tableLines);
      continue;
    }

    if (/^-\s+/.test(line) || /^\s+-\s+/.test(rawLine)) {
      const listLines = [];

      while (
        index < lines.length &&
        (/^-\s+/.test(lines[index].trim()) || /^\s+-\s+/.test(lines[index]))
      ) {
        listLines.push(lines[index]);
        index += 1;
      }

      html += renderList(listLines, "ul");
      continue;
    }

    if (/^\d+\.\s+/.test(line)) {
      const listLines = [];

      while (index < lines.length && /^\d+\.\s+/.test(lines[index].trim())) {
        listLines.push(lines[index]);
        index += 1;
      }

      html += renderList(listLines, "ol");
      continue;
    }

    if (isButtonLine(line)) {
      html += `
        <div class="button-row">
          <a class="button-link" href="#lead">${renderInline(extractButtonText(line))}</a>
        </div>
      `;
      index += 1;
      continue;
    }

    const paragraphLines = [line];
    index += 1;

    while (index < lines.length && !isBlockBoundary(lines[index])) {
      paragraphLines.push(lines[index].trim());
      index += 1;
    }

    const paragraph = paragraphLines.join(" ");
    const className = isWrappedByAsterisk(paragraph) ? ' class="note"' : "";
    html += `<p${className}>${renderInline(stripWrappingAsterisk(paragraph))}</p>`;
  }

  return html;
}

function renderTable(lines) {
  const rows = lines
    .filter((line) => !/^\|\s*:?-+:?\s*(\|\s*:?-+:?\s*)+\|?$/.test(line))
    .map((line) =>
      line
        .replace(/^\|/, "")
        .replace(/\|$/, "")
        .split("|")
        .map((cell) => cell.trim()),
    );

  const [head = [], ...body] = rows;

  return `
    <div class="table-wrap">
      <table>
        <thead>
          <tr>${head.map((cell) => `<th>${renderInline(cell)}</th>`).join("")}</tr>
        </thead>
        <tbody>
          ${body
            .map(
              (row) => `
                <tr>${row.map((cell) => `<td>${renderInline(cell)}</td>`).join("")}</tr>
              `,
            )
            .join("")}
        </tbody>
      </table>
    </div>
  `;
}

function renderList(lines, tagName) {
  const items = [];
  let current = null;

  for (const line of lines) {
    const match = line.match(/^(\s*)(?:-\s+|\d+\.\s+)(.+)$/);

    if (!match) {
      continue;
    }

    const indent = match[1].length;
    const item = { text: match[2], children: [] };

    if (indent > 0 && current) {
      current.children.push(item);
      continue;
    }

    items.push(item);
    current = item;
  }

  return renderListItems(items, tagName);
}

function renderListItems(items, tagName) {
  return `
    <${tagName}>
      ${items
        .map(
          (item) => `
            <li>
              ${renderInline(item.text)}
              ${item.children.length ? renderListItems(item.children, "ul") : ""}
            </li>
          `,
        )
        .join("")}
    </${tagName}>
  `;
}

function bindLeadForm() {
  const form = document.querySelector(".form-card");

  if (!form) {
    return;
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    form.reset();
    form.classList.add("is-submitted");
    form.querySelector(".form-note")?.classList.add("is-success");
  });
}

function isBlockBoundary(line) {
  const trimmed = line.trim();
  return (
    !trimmed ||
    trimmed.startsWith("### ") ||
    trimmed.startsWith("#### ") ||
    trimmed.startsWith(">") ||
    trimmed.startsWith("|") ||
    trimmed.startsWith("- ") ||
    /^\s+-\s+/.test(line) ||
    /^\d+\.\s+/.test(trimmed) ||
    isButtonLine(trimmed)
  );
}

function renderInline(value) {
  return escapeHtml(value)
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/\*([^*]+)\*/g, "<em>$1</em>");
}

function isButtonLine(line) {
  return /^\[Кнопка:\s*.+\]$/.test(line.trim());
}

function isFieldLine(line) {
  return /^\[Поле формы:\s*.+\]$/.test(line.trim());
}

function extractButtonText(line) {
  return line.trim().replace(/^\[Кнопка:\s*/, "").replace(/\]$/, "");
}

function extractFieldText(line) {
  return line.trim().replace(/^\[Поле формы:\s*/, "").replace(/\]$/, "");
}

function isWrappedByAsterisk(value) {
  return value.startsWith("*") && value.endsWith("*");
}

function stripWrappingAsterisk(value) {
  return isWrappedByAsterisk(value) ? value.slice(1, -1) : value;
}

function trimOuterBlankLines(lines) {
  const copy = [...lines];

  while (copy.length && !copy[0].trim()) {
    copy.shift();
  }

  while (copy.length && !copy[copy.length - 1].trim()) {
    copy.pop();
  }

  return copy;
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function escapeAttribute(value) {
  return escapeHtml(value).replace(/`/g, "&#096;");
}
