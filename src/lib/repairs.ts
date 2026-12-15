import type { PhotoName } from './photos';

// The repair services the business has confirmed it offers. No prices or turnaround times are stated:
// quotes are given after the team has seen the fault. Edit this list to change the Repairs page and homepage.
export interface RepairService { key: string; icon: string; title: string; text: string; photo: PhotoName }

export const REPAIR_SERVICES: RepairService[] = [
  { key: 'ev-battery', icon: 'plug', title: 'EV battery & charging', text: 'Charging faults, battery connections and power problems on electric motorcycles.', photo: 'repair-ev-charging' },
  { key: 'ev-motor', icon: 'motor', title: 'Motor & controller', text: 'Hub motor, controller, throttle and sensor faults on electric motorcycles.', photo: 'repair-ev-motor' },
  { key: 'servicing', icon: 'wrench', title: 'General servicing', text: 'Brakes, tyres, suspension, chains, lights and routine checks, electric or petrol.', photo: 'repair-servicing' },
  { key: 'petrol', icon: 'engine', title: 'Petrol engine repairs', text: 'Engine and mechanical repairs for Bajaj, TVS, Honda and Yamaha motorcycles.', photo: 'repair-engine' },
];
