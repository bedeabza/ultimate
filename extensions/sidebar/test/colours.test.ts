import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { temp } from '../../../test/helpers.ts'
import { colourOf, projectKey } from '../colour.shared.ts'
import { actions } from '../server.ts'

it('colours a project as projectColors names it, keeping sibling shades, and an unknown colour keeps its own', async () => {
  const userHome = await temp()
  await mkdir(join(userHome, '.ultimate'))
  await writeFile(
    join(userHome, '.ultimate/settings.json'),
    JSON.stringify({
      projectColors: { Shop: 'Orange', shop_docs: 'orange', ultimate: 'teal', web: 'plum' },
    }),
  )
  const notices: string[] = []
  const context = {
    host: { userHome, notice: (message: string) => notices.push(message) },
  } as never
  const chosen = (await actions.colors(null, context)) as Record<string, string>
  expect(chosen).toEqual({ shop: 'orange', 'shop docs': 'orange', ultimate: 'teal' })
  expect(notices).toEqual([expect.stringContaining('"plum" for web is not a palette colour')])

  const family = ['shop', 'shop-docs']
  const pick = (name: string) => colourOf(name, family, chosen[projectKey(name)])
  expect(pick('shop')).toEqual({ hue: 50, chroma: 0.06, lightness: 0 })
  expect(pick('shop-docs')).toEqual({ hue: 58, chroma: 0.06, lightness: -0.1 })
  expect(pick('ultimate').hue).toBe(190)
  expect(pick('web')).toEqual(colourOf('web', family))
})
