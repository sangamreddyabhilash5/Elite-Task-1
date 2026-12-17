import mongoose from 'mongoose';

/**
 * Establishes a Mongoose connection to MongoDB Atlas or local MongoDB.
 */
export async function connectDatabase(uri: string): Promise<void> {
  if (mongoose.connection.readyState === 1) {
    return;
  }
  await mongoose.connect(uri, {
    autoIndex: true,
  });
}

/**
 * Gracefully closes the active Mongoose connection.
 */
export async function disconnectDatabase(): Promise<void> {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}
