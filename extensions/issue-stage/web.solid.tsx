import { defineWebExtension, provide } from '@/sdk/solid'
import { RowMeta } from '../sidebar/ui.solid.tsx'
import { BabysatStage } from './label.solid.tsx'

export default defineWebExtension({
  provides: [provide(RowMeta, BabysatStage)],
})
