export type IssueStage = {
  issue: string
  status: string
  type: string
  returned: boolean
  at: number
}
export type Tone = 'returned' | 'done' | 'quiet'
