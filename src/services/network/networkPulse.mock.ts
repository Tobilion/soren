import { MockStorageService } from '../storage/storage.mock';
import { MockNetworkService } from './network.mock';

export class MockNetworkPulseService extends MockNetworkService {
  constructor() {
    super(() => new MockStorageService());
  }
}
