import { useState } from "react";

type Row = Record<string, number | null>;

export function Evaluation() {
  const [rows, setRows] = useState<Row[]>([]);
  const [error, setError] = useState("");

  async function load(file: File) {
    setRows([]);
    setError("");
    try {
      if (file.size > 2_000_000) throw Error();
      const data: unknown = JSON.parse(await file.text());
      if (!Array.isArray(data) || !data.length || data.length > 5000) throw Error();
      for (const row of data) {
        if (
          !row ||
          typeof row !== "object" ||
          Array.isArray(row) ||
          !Object.hasOwn(row, "faithfulness") ||
          Object.keys(row).length > 10 ||
          Object.values(row).some((v) => v !== null && (typeof v !== "number" || v < 0 || v > 1))
        )
          throw Error();
      }
      setRows(data);
    } catch {
      setError("Choose an Atlas RAGAS report with up to 5,000 cases and 2 MB.");
    }
  }

  return (
    <details className="evaluation">
      <summary>RAGAS evaluation {rows.length > 0 && "· " + rows.length + " cases"}</summary>
      <p>
        Open a score file from the evaluation script using <code>--report scores.json</code>. The file
        stays in this browser.
      </p>
      <input
        type="file"
        aria-label="Open RAGAS report"
        accept=".json"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void load(file);
        }}
      />
      {error && <p role="alert">{error}</p>}
      {rows.length > 0 && (
        <div className="scores">
          <table>
            <thead>
              <tr>
                <th>Case</th>
                {Object.keys(rows[0]).map((key) => (
                  <th key={key}>{key.replaceAll("_", " ")}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr>
                <th>Mean</th>
                {Object.keys(rows[0]).map((key) => {
                  const values = rows.map((row) => row[key]).filter((v) => v != null);
                  return (
                    <th key={key}>
                      {values.length
                        ? (values.reduce((a, b) => a + b, 0) / values.length).toFixed(3)
                        : "—"}
                    </th>
                  );
                })}
              </tr>
              {rows.map((row, i) => (
                <tr key={i}>
                  <td>{i + 1}</td>
                  {Object.keys(rows[0]).map((key) => (
                    <td key={key}>{row[key]?.toFixed(3) ?? "—"}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </details>
  );
}
