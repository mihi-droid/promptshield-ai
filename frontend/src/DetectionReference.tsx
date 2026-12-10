import { BarChart3, Shield } from 'lucide-react'
import evaluation from '../../backend/datasets/evaluation.json'
import threats from './threatCatalog.json'

const metrics = [
  { label: 'Precision', value: evaluation.precision },
  { label: 'Recall', value: evaluation.recall },
  { label: 'F1 score', value: evaluation.f1 },
]
const classes = ['Benign', 'Suspicious']

export function DetectionReference() {
  return <>
    <section className="wrap section" id="evaluation">
      <p className="eyebrow"><BarChart3 size={16}/> DETECTION EVALUATION</p>
      <h2>Model evaluation</h2>
      <p className="section-copy">
        {evaluation.model_version} was trained on {evaluation.train_records} synthetic entries and tested on {evaluation.test_records} held-out entries.
        These results describe the classifier on this dataset. They do not measure real-world accuracy or the full scanner’s performance.
      </p>
      <div className="evaluation-grid">
        {metrics.map(metric => <div className="card" key={metric.label}>
          <p>{metric.label}</p>
          <strong className="dashboard-total">{(metric.value * 100).toFixed(1)}%</strong>
        </div>)}
      </div>
      <div className="card evaluation-matrix">
        <table>
          <caption>Confusion matrix</caption>
          <thead><tr><th scope="col">Actual class</th>{classes.map(label =>
            <th scope="col" key={label}>Predicted {label.toLowerCase()}</th>)}</tr></thead>
          <tbody>{evaluation.confusion_matrix.map((row, index) => <tr key={classes[index]}>
            <th scope="row">{classes[index]}</th>
            {row.map((count, column) => <td key={classes[column]}>{count}</td>)}
          </tr>)}</tbody>
        </table>
      </div>
    </section>
    <section className="wrap section" id="threat-library">
      <p className="eyebrow"><Shield size={16}/> THREAT LIBRARY</p>
      <h2>Detection categories</h2>
      <p className="section-copy">Each entry describes an active pattern in the rule engine. Quoted examples or defensive discussions can trigger the same indicators.</p>
      <div className="cards threat-grid">
        {threats.map(threat => <article className="card" key={threat.id}>
          <h3>{threat.category}</h3>
          <p>{threat.explanation}</p>
          <p><strong>Mitigation.</strong> {threat.mitigation}</p>
        </article>)}
      </div>
    </section>
  </>
}
