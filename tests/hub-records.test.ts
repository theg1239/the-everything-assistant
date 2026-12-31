import assert from 'node:assert/strict'
import test from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import VTOPPanel from '../components/hub/panels/vtop-panel'
import { SyncBuilding } from '../components/hub/sync-building'
import { CAMPUS_PARTS, type CampusPart, type CampusState } from '../lib/campus/types'
import { joinCampus, normalizePart } from '../lib/campus/normalize'

test('the refresh list offers one choice for each command with aliases', () => {
  const html = renderToStaticMarkup(
    createElement(VTOPPanel, {
      linked: true,
      busy: undefined,
      snapshots: [],
      run: assert.fail,
      show: () => assert.fail(),
      onLink: assert.fail,
    })
  )
  for (const title of ['exam schedule', 'leave status', 'class messages']) {
    assert.equal(html.split(title).length - 1, 1)
  }
})

test('sync counts courses with pending work, even with multiple deadlines in one course', () => {
  const now = new Date('2026-12-30')
  const data = normalizePart(
    'da',
    {
      structured_data: {
        tables: [
          {
            headers: ['COURSE', 'TITLE', 'DUE', 'STATUS'],
            rows: [
              ['Algorithms', 'trees', '2027-01-04', 'pending'],
              ['Algorithms', 'sort', '2027-01-06', 'pending'],
              ['Calculus', 'limits', '2027-01-10', 'pending'],
              ['Physics', 'motion', '2027-01-11', 'submitted'],
            ],
          },
        ],
      },
    },
    now
  )!
  const parts = Object.fromEntries(
    CAMPUS_PARTS.map(part => [
      part,
      { syncedAt: part === 'da' ? now.toISOString() : null, stale: false, error: null },
    ])
  ) as CampusState['sync']['parts']
  const state: CampusState = {
    ...joinCampus([data]),
    linked: true,
    changes: [],
    pages: [],
    learned: [],
    sync: { state: 'idle', visitedAt: null, parts },
  }
  const html = renderToStaticMarkup(
    createElement(SyncBuilding, {
      state,
      reading: new Set<CampusPart>(),
      now: +now,
    })
  )
  assert.match(html, /2 courses due/)
})
