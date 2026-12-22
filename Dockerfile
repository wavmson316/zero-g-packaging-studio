FROM node:22-bookworm-slim

ENV NODE_ENV=production \
    ZERO_G_WEB=1 \
    ZERO_G_HOST=0.0.0.0 \
    OPENBOX3D_PORT=58176 \
    OPENBOX3D_DATA_DIR=/data/Projects

WORKDIR /opt/zero-g/runtime
COPY runtime/package.json runtime/package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts
COPY runtime/ ./
COPY Agent/ /opt/zero-g/Agent/
RUN ln -s /data /opt/zero-g/Data

VOLUME ["/data"]
EXPOSE 58176
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s \
  CMD node -e "fetch('http://127.0.0.1:58176/').then(r=>process.exit(r.status===200?0:1)).catch(()=>process.exit(1))"

CMD ["node", "web-server.mjs"]
