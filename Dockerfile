FROM node:20-alpine

WORKDIR /app
COPY mcp-stdio.mjs /app/mcp-stdio.mjs

ENV SOUPUP_SFX_MCP_URL=https://sfx.soupup.ai/mcp

ENTRYPOINT ["node", "/app/mcp-stdio.mjs"]
