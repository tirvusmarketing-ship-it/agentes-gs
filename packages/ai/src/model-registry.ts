import type { AIModelProfile } from './types';

export class AIModelProfileRegistry {
  private readonly profiles = new Map<string, AIModelProfile>();

  register(profile: AIModelProfile): this {
    this.profiles.set(profile.id, profile);
    return this;
  }

  get(profileId: string): AIModelProfile {
    const profile = this.profiles.get(profileId);
    if (!profile) {
      throw new Error(`AI model profile ${profileId} not found.`);
    }

    return profile;
  }

  has(profileId: string): boolean {
    return this.profiles.has(profileId);
  }

  list(): AIModelProfile[] {
    return Array.from(this.profiles.values());
  }
}
