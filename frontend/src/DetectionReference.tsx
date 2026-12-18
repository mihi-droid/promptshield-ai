import evaluation from '../../backend/datasets/evaluation.json'
import benchmark from '../../backend/datasets/external-evaluation.json'
import threats from './threatCatalog.json'

const metrics = [
  { label: 'Precision', value: evaluation.precision },
  { label: 'Recall', value: evaluation.recall },
  { label: 'F1 score', value: evaluation.f1 },
  { label: 'False-positive rate', value: evaluation.confusion_matrix[0][1] / evaluation.confusion_matrix[0].reduce((a, b) => a + b) },
]
const classes = ['Benign', 'Suspicious']

export function DetectionReference({ view }: { view: '/evaluation' | '/threats' }) {
  return view === '/evaluation' ? (
    <section className="wrap section" id="evaluation">
      <h1>Detection evaluation</h1>
      <h2>Public benchmark</h2>
      <p className="section-copy">{benchmark.source}. {benchmark.public_test.records} records. Suspicious means a rule matched.</p>
      <div className="evaluation-grid">
        {Object.entries({ Precision: benchmark.public_test.precision, Recall: benchmark.public_test.recall,
          'F1 score': benchmark.public_test.f1, 'False-positive rate': benchmark.public_test.false_positive_rate }).map(([label, value]) =>
          <div className="card" key={label}><p>{label}</p><strong className="dashboard-total">{(value * 100).toFixed(1)}%</strong></div>)}
      </div>
      <Matrix matrix={benchmark.public_test.confusion_matrix} caption="Public benchmark confusion matrix" />
      <p className="section-copy">Rules flagged {benchmark.hard_benign.confusion_matrix[0][1]} of {benchmark.hard_benign.records} separately written benign controls. These small tests describe the tested collections.</p>
      <h2>Synthetic classifier baseline</h2>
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
      <Matrix matrix={evaluation.confusion_matrix} caption="Synthetic classifier confusion matrix" />
    </section>
  ) : (
    <section className="wrap section" id="threat-library">
      <h1>Threat library</h1>
      <p className="section-copy">Each entry describes an active pattern in the rule engine. Quoted examples or defensive discussions can trigger the same indicators.</p>
      <div className="cards threat-grid">
        {threats.map(threat => <article className="card" key={threat.id}>
          <h3>{threat.category}</h3>
          <p>{threat.explanation}</p>
          <p><strong>Mitigation.</strong> {threat.mitigation}</p>
        </article>)}
      </div>
    </section>
  )
}

function Matrix({ matrix, caption }: { matrix: number[][]; caption: string }) {
  return (
      <div className="card evaluation-matrix">
        <table>
          <caption>{caption}</caption>
          <thead><tr><th scope="col">Actual class</th>{classes.map(label =>
            <th scope="col" key={label}>Predicted {label.toLowerCase()}</th>)}</tr></thead>
          <tbody>{matrix.map((row, index) => <tr key={classes[index]}>
            <th scope="row">{classes[index]}</th>
            {row.map((count, column) => <td key={classes[column]}>{count}</td>)}
          </tr>)}</tbody>
        </table>
      </div>
  )
}
