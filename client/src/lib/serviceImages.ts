const serviceImages: Record<string, string> = {
  "air-conditioning": "AC.png",
  refrigerators: "Refrigerator.png",
  "washing-machines": "Washing machine.png",
  microwaves: "Microwave.png",
  "water-purifiers": "Water purifier.png",
  geysers: "Geyser.png",
  gas: "Gas.png",
  fans: "Fan.png",
  switchboards: "Switchboard.png",
  wiring: "Wiring.png",
  lights: "Lights.png",
  inverters: "Inverter.png",
  "electrical-fittings": "Electrical fittings.png",
  laptops: "Laptop.png",
  "desktop-pcs": "Desktop PC.png",
  printers: "Printer.png",
  "wi-fi-and-routers": "Wi-Fi-Router.png",
  accessories: "Computer accessories.png",
  cctv: "CCTV installation and repair.png",
  "tap-and-pipe-leaks": "Tap leakage.png",
  "pipe-leakage": "Pipe leakage.png",
  drainage: "Drainage.png",
  "bathroom-fittings": "Bathroom fittings.png",
  "water-tanks": "Water tank.png",
  "plumbing-installation": "Plumbing installation.png",
  "door-repair": "Door repair.png",
  "furniture-repair": "Furniture repair.png",
  "bed-repair": "Bed repair.png",
  "cabinet-repair": "Cabinet repair.png",
  "furniture-assembly": "Furniture assembly.png",
};

export function serviceImageUrl(slug: string): string | undefined {
  const image = serviceImages[slug];
  return image ? `/images/${encodeURIComponent(image)}` : undefined;
}
