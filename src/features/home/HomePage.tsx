import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { PageHeader } from "../../shared/components/PageHeader";

const toolOptions = [
  { value: "minicorner", label: "MiniCorner" },
];

export function HomePage() {
  const navigate = useNavigate();
  const [selectedTool, setSelectedTool] = useState("minicorner");

  function handleOpenTool() {
    if (selectedTool === "minicorner") {
      navigate("/minicorner");
    }
  }

  return (
    <div className="home-page">
      <PageHeader title="Choisir un outil" subtitle="" />

      <section className="content-grid">
        <article className="card picker-card">
          <label className="field-group" htmlFor="tool-selector">
            <select
              id="tool-selector"
              className="select-input"
              value={selectedTool}
              onChange={(event) => setSelectedTool(event.target.value)}
            >
              {toolOptions.map((tool) => (
                <option key={tool.value} value={tool.value}>
                  {tool.label}
                </option>
              ))}
            </select>
          </label>

          <div className="action-row">
            <button className="primary-button" type="button" onClick={handleOpenTool}>
              Ouvrir
            </button>
          </div>
        </article>
      </section>
    </div>
  );
}
