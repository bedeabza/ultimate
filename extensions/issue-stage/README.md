Shows the Linear stage (`Code Review`, `Testing`, …) of each babysat branch as a small label in its In flight row, after its feature tag.

## Which rows

A branch is babysat when an enabled or paused automation named `Babysit <ID>` (a Linear id such as `ABC-12`) wakes
it: one of its subscribers is that conversation (`#id`, or a standing agent's `@name`). Paused ones and spent
one-shots count too, so a branch between passes keeps its label. The title plays no part.

## Where the stage comes from

The `stage {issue}` action calls the `linear` MCP server's `get_issue` from server code through mcp's `McpApi`: no
model run. The label reads it once when it mounts, again every 5 minutes while the row shows, and when the
automation fires. A failed read keeps the last stage; with none, or without a `linear` server, there is no label.

## Look

The status name in a quiet muted pill, amber when the issue came back to a stage it had left (a QA kickback to
In Progress), green once it is ready for release or completed. The tooltip gives the issue, its status and when it
was read.
