# Use an official Node.js runtime as the base image
FROM node:20-slim

# Set the working directory in the container
WORKDIR /app

# Copy package.json and package-lock.json (or yarn.lock)
# to the working directory and install dependencies.
# This step is cached by Docker, speeding up builds if dependencies don't change.
COPY package*.json ./
RUN npm install --production

# Copy the rest of your application code
COPY . .

# Your Node.js app should listen on this port inside the container.
# Make sure your server.js (or index.js) uses process.env.PORT || 3000
EXPOSE 3000

# Command to run your application
CMD ["npm", "start"]