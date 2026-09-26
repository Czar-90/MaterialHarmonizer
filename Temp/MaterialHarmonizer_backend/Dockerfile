FROM node:18-alpine

# Install Python 3 + pip for matching engine
RUN apk add --no-cache python3 py3-pip

WORKDIR /app

# Install Node dependencies
COPY package*.json ./
RUN npm ci --only=production

# Copy app source
COPY . .

# Install Python dependencies
RUN pip3 install --no-cache-dir -r python/requirements.txt

# Create uploads directory
RUN mkdir -p uploads

EXPOSE 5000

CMD ["node", "server.js"]
