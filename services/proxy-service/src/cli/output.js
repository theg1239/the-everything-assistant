'use strict'

const LABEL_HEADER = /^(topic|title|faculty|name|semester|subjects?|facility name|category name|course \(code - title\)|course name|class group|course title|event)$/i

function buildOptions(table) {
  const headers = (table.headers || []).map(h => String(h))
  return (table.rows || []).map((row, i) => {
    const cells = {}
    headers.forEach((header, col) => {
      cells[header] = String(row[col] ?? '').trim()
    })
    const values = headers.map(header => cells[header])
    let labelCol = headers.findIndex(header => LABEL_HEADER.test(header.trim()))
    let label
    if (/code/i.test(headers[0] || '') && headers.length > 1 && values[1]) {
      label = `${values[0]} — ${values[1]}`
      labelCol = 1
    } else {
      if (labelCol === -1) labelCol = 0
      label = values[labelCol] || values.find(Boolean) || `Option ${i + 1}`
    }
    const description = values
      .filter((value, col) => value && col !== labelCol && !(labelCol === 1 && col === 0) && value !== 'Open')
      .map((value, col) => value)
      .join(' · ')
    return {
      id: String(i + 1),
      index: i + 1,
      label,
      ...(description ? { description } : {}),
      cells,
      text: values.join(' '),
    }
  })
}

const publicOption = option => ({
  id: option.id,
  index: option.index,
  label: option.label,
  ...(option.description ? { description: option.description } : {}),
  values: option.cells,
})

module.exports = { buildOptions, publicOption }
