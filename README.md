# Concur Jira MCP

MCP (Model Context Protocol) server for Concur Jira (jira.concur.com) search and ticket management functionality.

## Quick Start

### Prerequisites
- Ensure your environment has Node.js installed, node version >= 20.0
- This MCP supports both cookie-based access and API token-based Jira access
- Ensure you can properly authenticate and access jira.concur.com on your device

### Local Installation

```bash
git clone https://github.com/akshay-baiplawat/sap-concur-jira-mcp.git
cd sap-concur-jira-mcp
npm install
npm run build
```

Configure the locally running MCP server in your AI client:

**Claude Code (VS Code extension):** Add to `~/.claude.json`

```json
{
  "mcpServers": {
    "concur-jira": {
      "command": "node",
      "args": ["/path/to/sap-concur-jira-mcp/dist/index.js"],
      "env": {
        "JIRA_DOMAIN": "jira.concur.com",
        "JIRA_API_TOKEN": "your-api-token-here"
      }
    }
  }
}
```

> **Note:** Claude Code reads MCP server config from `~/.claude.json`. Editing `~/.claude/settings.json` has no effect on MCP env vars. To update the token, either edit `~/.claude.json` directly or use `/mcp` in the Claude Code terminal and select the server to edit its config.

## Authentication Methods

### 1. API Token Authentication (Recommended)

API token authentication uses Jira personal access tokens.

**Configuration** (in `~/.claude.json`):
```json
{
  "mcpServers": {
    "concur-jira": {
      "command": "node",
      "args": ["/path/to/sap-concur-jira-mcp/dist/index.js"],
      "env": {
        "JIRA_DOMAIN": "jira.concur.com",
        "JIRA_API_TOKEN": "your-api-token-here"
      }
    }
  }
}
```

**Environment Variables:**
- `JIRA_DOMAIN`: Your Jira domain (default: "jira.concur.com")
- `JIRA_API_TOKEN`: Jira personal access token

**How to get a Jira API token:**
1. Log in to jira.concur.com
2. Go to Profile → Personal Access Tokens
3. Create a new token with appropriate permissions

### 2. Cookie-based Authentication (Alternative)

Cookie-based authentication uses browser session cookies.

**Configuration:**
```json
{
  "mcpServers": {
    "concur-jira": {
      "command": "node",
      "args": ["/path/to/sap-concur-jira-mcp/dist/index.js"],
      "env": {
        "JIRA_DOMAIN": "jira.concur.com",
        "AUTH_COOKIE_DIR": "/path/to/your/cookie_file_store_folder"
      }
    }
  }
}
```

**Environment Variables:**
- `JIRA_DOMAIN`: Your Jira domain (default: "jira.concur.com")
- `AUTH_COOKIE_DIR`: Directory where cookies are stored (optional, defaults to `~/.sap-mcp/cookies/sap-jira`)

## Read-Only Mode

The server ships with **read-only mode enabled by default** (`readonlyMode = true` in `jira-server.ts`).

In read-only mode the following tools are **disabled** and will return an error if called:

| Tool | Reason blocked |
| ---- | -------------- |
| `create_issue` | Creates data |
| `update_issue` | Modifies data |
| `delete_issue` | Destructive |
| `update_transition` | Changes status |
| `add_comment` | Creates data |
| `delete_comment` | Destructive |
| `upload_attachment` | Creates data |
| `delete_attachment` | Destructive |
| `update_issue_sprint` | Modifies data |
| `link_issues` | Creates data |

All **read** tools (`get_issue`, `search_issues`, `get_issue_with_linked_issues`, `get_epic_issues`, `get_issue_changelog`, `bulk_get_issues`, `get_transitions`, `download_attachment`, user/field/sprint lookups, `jql_examples`) are always available regardless of mode.

To enable write tools, set `readonlyMode = false` in `src/services/jira-server.ts` and rebuild.

## Available Tools

### Core Issue Operations

1. **create_issue**: Create a new Jira issue
2. **search_issues**: Search issues with advanced filters (supports sprint, JQL extensions, etc.)
3. **get_issue**: Get detailed information for a specific issue
4. **update_issue**: Update an existing issue's fields
5. **delete_issue**: Delete an issue (use with caution)

### Status & Transitions

1. **get_transitions**: Get available transitions (status changes) for an issue
2. **update_transition**: Change the status of an issue using a transition ID

### Comment Operations

1. **add_comment**: Add a comment to an issue
2. **delete_comment**: Delete a comment from an issue

### Attachment Operations

1. **download_attachment**: Download one or more attachments from an issue (returns base64-encoded content)
2. **upload_attachment**: Upload one or more files as attachments to an issue
3. **delete_attachment**: Delete an attachment from an issue by attachment ID

### User Information

1. **get_user_info**: Get detailed user information (name, email, display name, etc.)
2. **get_user_id**: Get user ID (can be used as assignee)

### Field Metadata

1. **get_field_metadata**: Get metadata for a specific field by ID
2. **get_field_metadata_by_name**: Get field metadata by field name for a specific issue type
3. **get_required_fields_structure**: Get required fields structure for creating a specific issue type
4. **get_project_issue_types**: Get all issue types for a project

### Sprint Management

1. **get_issue_sprint_values**: Get sprint values for a specific issue
2. **get_project_sprint_values**: Get sprint values for a project
3. **update_issue_sprint**: Update an issue's sprint (using Agile API)

### Linked Issues & Bulk Operations

1. **get_issue_with_linked_issues**: Fetch an issue and all its linked issues in a single call — returns the main issue plus a `linkedIssues` array with `linkType`, `direction`, `issueKey`, `summary`, `status`, `type`, `assignee`, `priority`
2. **link_issues**: Create a link between two issues (e.g. Causes, Blocks, Relates, Duplicate, Cloners)
3. **get_epic_issues**: Fetch all issues belonging to an Epic, with optional status filter
4. **get_issue_changelog**: Fetch the full change history of an issue (status transitions, field changes, assignee changes), sorted newest first, with optional field filter
5. **bulk_get_issues**: Fetch up to 50 issues in a single parallel call — per-issue errors do not fail the whole request

### JQL Query Helper

1. **jql_examples**: Get JQL query examples with current Jira metadata (projects, fields, statuses, etc.)

## Usage Examples

### Search issues
```json
{
  "tool": "search_issues",
  "arguments": {
    "projectKey": "CONCUR",
    "jql": "status = Open",
    "maxResults": 20
  }
}
```

### Get issue details
```json
{
  "tool": "get_issue",
  "arguments": {
    "issueKey": "CONCUR-12345"
  }
}
```

### Create a new issue
```json
{
  "tool": "create_issue",
  "arguments": {
    "projectKey": "CONCUR",
    "summary": "Fix login bug",
    "description": "Users cannot login after latest deployment",
    "type": "Bug"
  }
}
```

### Update an existing issue
```json
{
  "tool": "update_issue",
  "arguments": {
    "issueKey": "CONCUR-12345",
    "summary": "Updated summary",
    "description": "Updated description"
  }
}
```

### Add a comment to an issue
```json
{
  "tool": "add_comment",
  "arguments": {
    "issue_key": "CONCUR-12345",
    "comment": "Issue reproduced and fix is in progress"
  }
}
```

## Template Configuration

### Configure the `.jira-config.json` file

`.jira-config.json` is a template configuration file for issue creation.

**Configuration Example**:

```json
[
  {
    "projectKey": "CONCUR",
    "create_issue_template": [
      {
        "type": "Bug",
        "summary": "",
        "description": "*Current behavior:*\n\n*Expected behavior:*\n\n*Steps to reproduce:*\n1. \n2. \n3. ",
        "issuetype": {"name": "Bug"},
        "priority": {"name": "Medium"}
      },
      {
        "type": "Story",
        "summary": "",
        "description": "*As a* [user type]\n*I want* [goal]\n*So that* [benefit]",
        "issuetype": {"name": "Story"},
        "priority": {"name": "Medium"}
      }
    ]
  }
]
```

**Template Description**:
- **projectKey**: Project key value from your Concur Jira
- **create_issue_template**: Array of issue creation templates for this project
- **type**: Issue type (Bug, Story, Task, Epic, Sub-task)
- **Required fields**: `summary` is typically required
- **Custom fields**: Fields starting with `customfield_` are custom fields

## Environment Variables

### General Configuration
- **`JIRA_DOMAIN`**: Jira server domain
  - Default: `jira.concur.com`

- **`JIRA_CONFIG_DIR`**: Configuration file path (optional)
  - Directory for storing `.jira-config.json` configuration file
  - Default: `dist/` directory (module installation location)

### API Token Authentication
- **`JIRA_API_TOKEN`**: Jira personal access token
  ```bash
  export JIRA_API_TOKEN="your-api-token-here"
  ```

### Cookie Authentication
- **`AUTH_COOKIE_DIR`**: Cookie storage directory (optional)
  ```bash
  export AUTH_COOKIE_DIR="/custom/path/to/cookies"
  ```

## Error Handling

### Common Errors

- `NETWORK_ERROR`: Check connectivity to jira.concur.com
- `TICKET_NOT_FOUND`: Invalid ticket key or no access
- `INVALID_TICKET_KEY`: Incorrect ticket key format
- `JQL_ERROR`: Invalid JQL query syntax
- `401 Unauthorized`: Invalid or expired API token

### Troubleshooting

**"Cannot connect to MCP server"**
- Verify the path to `dist/index.js` is correct in your client configuration
- Ensure the project is built: `npm run build`
- Check that Node.js is installed and accessible

**"Authentication Required" errors**
- Verify your JIRA_API_TOKEN is valid
- Check if the token has the required permissions
- Ensure you have access to jira.concur.com

**"JQL query failed"**
- First use the `jql_examples` tool to get current metadata
- Verify project names and field IDs are correct
- Test JQL syntax with simple queries first

### Debug Mode

Enable verbose logging:
```bash
DEBUG=* npm start
```

## Development

```bash
# Build
npm run build

# Development mode
npm run dev

# Start built version
npm start
```

## License

MIT License
