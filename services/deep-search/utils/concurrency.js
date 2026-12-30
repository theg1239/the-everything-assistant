async function mapWithConcurrency(items, limit, fn) {
  const results = new Array(items.length)
  const queue = items.entries()
  let failed = false

  const worker = async () => {
    for (const [index, item] of queue) {
      if (failed) return
      try {
        results[index] = await fn(item, index)
      } catch (error) {
        failed = true
        throw error
      }
    }
  }

  const workerCount = Math.max(1, Math.min(limit, items.length))
  await Promise.all(Array.from({ length: workerCount }, worker))
  return results
}

module.exports = { mapWithConcurrency }
