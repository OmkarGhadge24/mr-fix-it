import { AccountStatus, ListingStatus, Prisma, UserRole } from "@prisma/client";
import bcrypt from "bcryptjs";
import { prisma } from "../src/db.js";

const categories = [
  {
    name: "Home Appliances",
    slug: "home-appliances",
    description: "Repair help for common household appliances.",
    subcategories: [
      { name: "Air conditioning", slug: "air-conditioning" },
      { name: "Refrigerators", slug: "refrigerators" },
      { name: "Washing machines", slug: "washing-machines" },
      { name: "Microwaves", slug: "microwaves" },
      { name: "Water purifiers", slug: "water-purifiers" },
      { name: "Geysers", slug: "geysers" },
      { name: "Gas", slug: "gas" },
    ],
  },
  {
    name: "Electrical Services",
    slug: "electrical",
    description: "Household electrical fixtures and wiring.",
    subcategories: [
      { name: "Fans", slug: "fans" },
      { name: "Switchboards", slug: "switchboards" },
      { name: "Wiring", slug: "wiring" },
      { name: "Lights", slug: "lights" },
      { name: "Inverters", slug: "inverters" },
      { name: "Electrical fittings", slug: "electrical-fittings" },
    ],
  },
  {
    name: "Computer & Technology",
    slug: "computer-technology",
    description: "Computer, printer, network and technology repairs.",
    subcategories: [
      { name: "Laptops", slug: "laptops" },
      { name: "Desktop PCs", slug: "desktop-pcs" },
      { name: "Printers", slug: "printers" },
      { name: "Wi-Fi and routers", slug: "wi-fi-and-routers" },
      { name: "Computer accessories", slug: "accessories" },
      { name: "CCTV installation and repair", slug: "cctv" },
    ],
  },
  {
    name: "Plumbing Services",
    slug: "plumbing",
    description: "Water, drainage and bathroom fixture repairs.",
    subcategories: [
      { name: "Tap leakage", slug: "tap-and-pipe-leaks" },
      { name: "Pipe leakage", slug: "pipe-leakage" },
      { name: "Drainage", slug: "drainage" },
      { name: "Bathroom fittings", slug: "bathroom-fittings" },
      { name: "Water tanks", slug: "water-tanks" },
      { name: "Plumbing installation", slug: "plumbing-installation" },
    ],
  },
  {
    name: "Carpentry & Furniture",
    slug: "carpentry-furniture",
    description: "Repair, installation and assembly for doors and furniture.",
    subcategories: [
      { name: "Door repair", slug: "door-repair" },
      { name: "Furniture repair", slug: "furniture-repair" },
      { name: "Bed repair", slug: "bed-repair" },
      { name: "Cabinet repair", slug: "cabinet-repair" },
      { name: "Furniture assembly", slug: "furniture-assembly" },
    ],
  },
];

type AvailabilityPattern = "weekday-day" | "weekday-late" | "six-day" | "weekend-flex";

interface PresentationTechnician {
  name: string;
  email: string;
  businessName: string;
  categorySlug: string;
  subcategorySlug: string;
  locality: string;
  city: string;
  latitude: number;
  longitude: number;
  experienceYears: number;
  startingPrice: number;
  description: string;
  availabilityPattern: AvailabilityPattern;
}

const presentationTechnicians: PresentationTechnician[] = [
  {
    name: "Aarav Deshmukh",
    email: "aarav.deshmukh@mail.com",
    businessName: "QuickFix Home Services",
    categorySlug: "electrical",
    subcategorySlug: "electrical-fittings",
    locality: "Andheri West",
    city: "Mumbai",
    latitude: 19.1363,
    longitude: 72.8293,
    experienceYears: 9,
    startingPrice: 350,
    description: "Practical electrical fitting and fault-check support for homes and small offices.",
    availabilityPattern: "weekday-day",
  },
  {
    name: "Meera Kulkarni",
    email: "meera.kulkarni@mail.com",
    businessName: "Spark & Safety Electricals",
    categorySlug: "electrical",
    subcategorySlug: "switchboards",
    locality: "Bandra East",
    city: "Mumbai",
    latitude: 19.055,
    longitude: 72.842,
    experienceYears: 7,
    startingPrice: 400,
    description: "Focused switchboard repair, labeling, and safe electrical troubleshooting.",
    availabilityPattern: "weekday-late",
  },
  {
    name: "Rohan Patil",
    email: "rohan.patil@mail.com",
    businessName: "Powai Power Care",
    categorySlug: "electrical",
    subcategorySlug: "wiring",
    locality: "Powai",
    city: "Mumbai",
    latitude: 19.1176,
    longitude: 72.906,
    experienceYears: 11,
    startingPrice: 450,
    description: "Residential wiring inspection, repairs, and organized cable work.",
    availabilityPattern: "six-day",
  },
  {
    name: "Sana Shaikh",
    email: "sana.shaikh@mail.com",
    businessName: "BrightLine Electric Works",
    categorySlug: "electrical",
    subcategorySlug: "lights",
    locality: "Kurla West",
    city: "Mumbai",
    latitude: 19.0726,
    longitude: 72.8845,
    experienceYears: 6,
    startingPrice: 300,
    description: "Lighting installation, replacement, and simple electrical fault diagnosis.",
    availabilityPattern: "weekend-flex",
  },
  {
    name: "Nikhil Joshi",
    email: "nikhil.joshi@mail.com",
    businessName: "Reliable Wiring Solutions",
    categorySlug: "electrical",
    subcategorySlug: "inverters",
    locality: "Borivali West",
    city: "Mumbai",
    latitude: 19.2307,
    longitude: 72.8567,
    experienceYears: 13,
    startingPrice: 500,
    description: "Inverter connection, wiring checks, and household power backup support.",
    availabilityPattern: "weekday-day",
  },
  {
    name: "Priya Nair",
    email: "priya.nair@mail.com",
    businessName: "CoolNest Appliance Care",
    categorySlug: "home-appliances",
    subcategorySlug: "air-conditioning",
    locality: "Malad West",
    city: "Mumbai",
    latitude: 19.1864,
    longitude: 72.8484,
    experienceYears: 8,
    startingPrice: 650,
    description: "Air-conditioner cleaning, servicing, and common performance repairs.",
    availabilityPattern: "six-day",
  },
  {
    name: "Aditya More",
    email: "aditya.more@mail.com",
    businessName: "FreshAir AC & Appliance Service",
    categorySlug: "home-appliances",
    subcategorySlug: "air-conditioning",
    locality: "Ghatkopar East",
    city: "Mumbai",
    latitude: 19.085,
    longitude: 72.909,
    experienceYears: 10,
    startingPrice: 700,
    description: "AC servicing and appliance troubleshooting with careful on-site diagnosis.",
    availabilityPattern: "weekday-late",
  },
  {
    name: "Farhan Khan",
    email: "farhan.khan@mail.com",
    businessName: "ComfortCare Appliance Repairs",
    categorySlug: "home-appliances",
    subcategorySlug: "refrigerators",
    locality: "Andheri East",
    city: "Mumbai",
    latitude: 19.115,
    longitude: 72.869,
    experienceYears: 12,
    startingPrice: 550,
    description: "Refrigerator cooling, noise, and door-seal repair support.",
    availabilityPattern: "weekday-day",
  },
  {
    name: "Kavita Jadhav",
    email: "kavita.jadhav@mail.com",
    businessName: "BluePeak Cooling Services",
    categorySlug: "home-appliances",
    subcategorySlug: "washing-machines",
    locality: "Kandivali East",
    city: "Mumbai",
    latitude: 19.207,
    longitude: 72.868,
    experienceYears: 7,
    startingPrice: 500,
    description: "Washing-machine drainage, noise, and common cycle issue repairs.",
    availabilityPattern: "weekend-flex",
  },
  {
    name: "Suresh Pawar",
    email: "suresh.pawar@mail.com",
    businessName: "HomeEase Repair Centre",
    categorySlug: "home-appliances",
    subcategorySlug: "microwaves",
    locality: "Dadar West",
    city: "Mumbai",
    latitude: 19.0196,
    longitude: 72.8424,
    experienceYears: 14,
    startingPrice: 450,
    description: "Microwave, purifier, and small household appliance repair assistance.",
    availabilityPattern: "six-day",
  },
  {
    name: "Ishan Mehta",
    email: "ishan.mehta@mail.com",
    businessName: "ByteBridge Computer Care",
    categorySlug: "computer-technology",
    subcategorySlug: "laptops",
    locality: "Vile Parle East",
    city: "Mumbai",
    latitude: 19.100,
    longitude: 72.847,
    experienceYears: 8,
    startingPrice: 500,
    description: "Laptop diagnostics, software cleanup, and hardware troubleshooting.",
    availabilityPattern: "weekday-late",
  },
  {
    name: "Ayesha Merchant",
    email: "ayesha.merchant@mail.com",
    businessName: "ClickRight Tech Support",
    categorySlug: "computer-technology",
    subcategorySlug: "desktop-pcs",
    locality: "Bandra West",
    city: "Mumbai",
    latitude: 19.0544,
    longitude: 72.8402,
    experienceYears: 6,
    startingPrice: 450,
    description: "Desktop setup, upgrades, slow-performance checks, and peripheral support.",
    availabilityPattern: "weekday-day",
  },
  {
    name: "Devendra Shinde",
    email: "devendra.shinde@mail.com",
    businessName: "NextDesk IT Services",
    categorySlug: "computer-technology",
    subcategorySlug: "printers",
    locality: "Thane West",
    city: "Thane",
    latitude: 19.2183,
    longitude: 72.9781,
    experienceYears: 10,
    startingPrice: 400,
    description: "Printer setup, connectivity, and recurring print-quality troubleshooting.",
    availabilityPattern: "six-day",
  },
  {
    name: "Neha Bhosale",
    email: "neha.bhosale@mail.com",
    businessName: "SmartFix Laptop Clinic",
    categorySlug: "computer-technology",
    subcategorySlug: "laptops",
    locality: "Chembur",
    city: "Mumbai",
    latitude: 19.052,
    longitude: 72.900,
    experienceYears: 5,
    startingPrice: 550,
    description: "Laptop repair, operating-system checks, and accessory diagnosis.",
    availabilityPattern: "weekend-flex",
  },
  {
    name: "Karan Fernandes",
    email: "karan.fernandes@mail.com",
    businessName: "TechNest Device Repair",
    categorySlug: "computer-technology",
    subcategorySlug: "wi-fi-and-routers",
    locality: "Vashi",
    city: "Navi Mumbai",
    latitude: 19.0771,
    longitude: 72.9986,
    experienceYears: 9,
    startingPrice: 450,
    description: "Router setup, Wi-Fi coverage checks, and small-office network support.",
    availabilityPattern: "weekday-late",
  },
  {
    name: "Omkar Sawant",
    email: "omkar.sawant@mail.com",
    businessName: "FlowCare Plumbing Services",
    categorySlug: "plumbing",
    subcategorySlug: "tap-and-pipe-leaks",
    locality: "Borivali East",
    city: "Mumbai",
    latitude: 19.225,
    longitude: 72.864,
    experienceYears: 11,
    startingPrice: 350,
    description: "Tap, pipe, and concealed leak diagnosis for apartments and homes.",
    availabilityPattern: "weekday-day",
  },
  {
    name: "Zoya Momin",
    email: "zoya.momin@mail.com",
    businessName: "ClearFlow Pipe & Tap Repairs",
    categorySlug: "plumbing",
    subcategorySlug: "pipe-leakage",
    locality: "Andheri West",
    city: "Mumbai",
    latitude: 19.1363,
    longitude: 72.8293,
    experienceYears: 8,
    startingPrice: 400,
    description: "Pipe leakage, joint repair, and practical water-flow troubleshooting.",
    availabilityPattern: "six-day",
  },
  {
    name: "Prasad Chavan",
    email: "prasad.chavan@mail.com",
    businessName: "AquaLine Home Plumbing",
    categorySlug: "plumbing",
    subcategorySlug: "drainage",
    locality: "Mulund West",
    city: "Mumbai",
    latitude: 19.172,
    longitude: 72.942,
    experienceYears: 12,
    startingPrice: 450,
    description: "Drainage clearing, blockage checks, and household plumbing maintenance.",
    availabilityPattern: "weekday-late",
  },
  {
    name: "Rehan Qureshi",
    email: "rehan.qureshi@mail.com",
    businessName: "RapidDrain Plumbing Care",
    categorySlug: "plumbing",
    subcategorySlug: "bathroom-fittings",
    locality: "Kurla East",
    city: "Mumbai",
    latitude: 19.072,
    longitude: 72.891,
    experienceYears: 7,
    startingPrice: 375,
    description: "Bathroom fitting replacement, seal checks, and water-flow corrections.",
    availabilityPattern: "weekend-flex",
  },
  {
    name: "Ananya Desai",
    email: "ananya.desai@mail.com",
    businessName: "NeatNest Plumbing Solutions",
    categorySlug: "plumbing",
    subcategorySlug: "plumbing-installation",
    locality: "Nerul",
    city: "Navi Mumbai",
    latitude: 19.033,
    longitude: 73.0297,
    experienceYears: 10,
    startingPrice: 500,
    description: "New plumbing installation, fixture alignment, and pressure checks.",
    availabilityPattern: "weekday-day",
  },
  {
    name: "Vishal Gaikwad",
    email: "vishal.gaikwad@mail.com",
    businessName: "WoodWorks by Vishal",
    categorySlug: "carpentry-furniture",
    subcategorySlug: "furniture-repair",
    locality: "Goregaon East",
    city: "Mumbai",
    latitude: 19.166,
    longitude: 72.861,
    experienceYears: 13,
    startingPrice: 600,
    description: "Furniture repair, hinge adjustment, and household wood restoration.",
    availabilityPattern: "six-day",
  },
  {
    name: "Ritu Malhotra",
    email: "ritu.malhotra@mail.com",
    businessName: "GoodGrain Furniture Repair",
    categorySlug: "carpentry-furniture",
    subcategorySlug: "door-repair",
    locality: "Juhu",
    city: "Mumbai",
    latitude: 19.107,
    longitude: 72.826,
    experienceYears: 9,
    startingPrice: 550,
    description: "Door alignment, hinge repair, and frame adjustment for homes.",
    availabilityPattern: "weekday-late",
  },
  {
    name: "Sameer Inamdar",
    email: "sameer.inamdar@mail.com",
    businessName: "Cornerstone Carpentry Studio",
    categorySlug: "carpentry-furniture",
    subcategorySlug: "cabinet-repair",
    locality: "Dadar East",
    city: "Mumbai",
    latitude: 19.018,
    longitude: 72.843,
    experienceYears: 15,
    startingPrice: 650,
    description: "Cabinet repair, drawer fixes, and custom-fit wood adjustments.",
    availabilityPattern: "weekday-day",
  },
  {
    name: "Snehal Koli",
    email: "snehal.koli@mail.com",
    businessName: "Fix & Finish Furniture Care",
    categorySlug: "carpentry-furniture",
    subcategorySlug: "furniture-assembly",
    locality: "Thane East",
    city: "Thane",
    latitude: 19.218,
    longitude: 72.995,
    experienceYears: 8,
    startingPrice: 500,
    description: "Furniture assembly, fitting checks, and on-site finish corrections.",
    availabilityPattern: "weekend-flex",
  },
  {
    name: "Arjun Pillai",
    email: "arjun.pillai@mail.com",
    businessName: "Oakline Furniture Works",
    categorySlug: "carpentry-furniture",
    subcategorySlug: "bed-repair",
    locality: "Airoli",
    city: "Navi Mumbai",
    latitude: 19.160,
    longitude: 72.999,
    experienceYears: 10,
    startingPrice: 575,
    description: "Bed, frame, and furniture joint repair with attention to finish and fit.",
    availabilityPattern: "six-day",
  },
];

const adminAccounts = [
  {
    name: "Presentation Admin One",
    email: "admin.mrfixit.one@mail.com",
    passwordEnv: "SEED_ADMIN_PASSWORD_1",
  },
  {
    name: "Presentation Admin Two",
    email: "admin.mrfixit.two@mail.com",
    passwordEnv: "SEED_ADMIN_PASSWORD_2",
  },
] as const;

const availabilityPatterns: Record<
  AvailabilityPattern,
  Array<{ dayOfWeek: number; startTime: string; endTime: string }>
> = {
  "weekday-day": [
    { dayOfWeek: 1, startTime: "09:00", endTime: "18:00" },
    { dayOfWeek: 2, startTime: "09:00", endTime: "18:00" },
    { dayOfWeek: 3, startTime: "09:00", endTime: "18:00" },
    { dayOfWeek: 4, startTime: "09:00", endTime: "18:00" },
    { dayOfWeek: 5, startTime: "09:00", endTime: "18:00" },
  ],
  "weekday-late": [
    { dayOfWeek: 1, startTime: "11:00", endTime: "20:00" },
    { dayOfWeek: 2, startTime: "11:00", endTime: "20:00" },
    { dayOfWeek: 3, startTime: "11:00", endTime: "20:00" },
    { dayOfWeek: 4, startTime: "11:00", endTime: "20:00" },
    { dayOfWeek: 5, startTime: "11:00", endTime: "20:00" },
  ],
  "six-day": [
    { dayOfWeek: 1, startTime: "08:00", endTime: "17:00" },
    { dayOfWeek: 2, startTime: "08:00", endTime: "17:00" },
    { dayOfWeek: 3, startTime: "08:00", endTime: "17:00" },
    { dayOfWeek: 4, startTime: "08:00", endTime: "17:00" },
    { dayOfWeek: 5, startTime: "08:00", endTime: "17:00" },
    { dayOfWeek: 6, startTime: "08:00", endTime: "14:00" },
  ],
  "weekend-flex": [
    { dayOfWeek: 2, startTime: "10:00", endTime: "19:00" },
    { dayOfWeek: 3, startTime: "10:00", endTime: "19:00" },
    { dayOfWeek: 4, startTime: "10:00", endTime: "19:00" },
    { dayOfWeek: 5, startTime: "10:00", endTime: "19:00" },
    { dayOfWeek: 6, startTime: "10:00", endTime: "19:00" },
    { dayOfWeek: 0, startTime: "10:00", endTime: "15:00" },
  ],
};

function readPassword(envName: string): string {
  const value = process.env[envName];
  if (!value || value.length < 16) {
    throw new Error(`Set ${envName} to a unique password of at least 16 characters.`);
  }
  return value;
}

async function main() {
  const technicianPassword = readPassword("SEED_TECHNICIAN_PASSWORD");
  const adminPasswords = adminAccounts.map((account) => readPassword(account.passwordEnv));
  if (new Set(adminPasswords).size !== adminPasswords.length) {
    throw new Error("The two seeded admin passwords must be different.");
  }

  const technicianPasswordHash = await bcrypt.hash(technicianPassword, 12);
  const adminPasswordHashes = await Promise.all(
    adminPasswords.map((password) => bcrypt.hash(password, 12)),
  );

  for (const categoryData of categories) {
    const category = await prisma.serviceCategory.upsert({
      where: { slug: categoryData.slug },
      update: {
        name: categoryData.name,
        description: categoryData.description,
        isActive: true,
      },
      create: {
        name: categoryData.name,
        slug: categoryData.slug,
        description: categoryData.description,
      },
    });

    for (const serviceData of categoryData.subcategories) {
      await prisma.serviceSubcategory.upsert({
        where: { slug: serviceData.slug },
        update: { categoryId: category.id, name: serviceData.name, isActive: true },
        create: { categoryId: category.id, name: serviceData.name, slug: serviceData.slug },
      });
    }
  }

  const seededAdmins = await Promise.all(
    adminAccounts.map(async (account, index) =>
      prisma.user.upsert({
        where: { email: account.email },
        update: {
          name: account.name,
          phone: null,
          passwordHash: adminPasswordHashes[index]!,
          role: UserRole.ADMIN,
          accountStatus: AccountStatus.ACTIVE,
        },
        create: {
          name: account.name,
          email: account.email,
          passwordHash: adminPasswordHashes[index]!,
          role: UserRole.ADMIN,
        },
      }),
    ),
  );
  const primaryAdmin = seededAdmins[0];
  if (!primaryAdmin) throw new Error("The primary presentation admin was not seeded.");

  for (const demo of presentationTechnicians) {
    await prisma.$transaction(async (tx) => {
      const user = await tx.user.upsert({
        where: { email: demo.email },
        update: {
          name: demo.name,
          phone: null,
          passwordHash: technicianPasswordHash,
          role: UserRole.TECHNICIAN,
          accountStatus: AccountStatus.ACTIVE,
        },
        create: {
          name: demo.name,
          email: demo.email,
          passwordHash: technicianPasswordHash,
          role: UserRole.TECHNICIAN,
        },
      });

      const profile = await tx.technicianProfile.upsert({
        where: { userId: user.id },
        update: {
          businessName: demo.businessName,
          description: demo.description,
          experienceYears: demo.experienceYears,
          serviceRadiusKm: 25,
          listingStatus: ListingStatus.APPROVED,
          listingNote: "Fictional presentation profile. Listing review only; not a business verification.",
          publicPhone: false,
          profileImageUrl: null,
          verificationSubmittedAt: new Date(),
          verificationReviewedAt: new Date(),
          verificationReviewedById: primaryAdmin.id,
        },
        create: {
          userId: user.id,
          businessName: demo.businessName,
          description: demo.description,
          experienceYears: demo.experienceYears,
          serviceRadiusKm: 25,
          listingStatus: ListingStatus.APPROVED,
          listingNote: "Fictional presentation profile. Listing review only; not a business verification.",
          verificationSubmittedAt: new Date(),
          verificationReviewedAt: new Date(),
          verificationReviewedById: primaryAdmin.id,
        },
      });

      const subcategory = await tx.serviceSubcategory.findFirstOrThrow({
        where: {
          slug: demo.subcategorySlug,
          category: { slug: demo.categorySlug, isActive: true },
          isActive: true,
        },
        select: { id: true },
      });

      await tx.technicianService.deleteMany({ where: { technicianId: profile.id } });
      await tx.technicianServiceArea.deleteMany({ where: { technicianId: profile.id } });
      await tx.technicianAvailability.deleteMany({ where: { technicianId: profile.id } });
      await tx.technicianVerificationReview.deleteMany({ where: { technicianId: profile.id } });

      await tx.technicianService.create({
        data: {
          technicianId: profile.id,
          subcategoryId: subcategory.id,
          startingPrice: new Prisma.Decimal(demo.startingPrice),
          notes: "Fictional presentation starting price.",
        },
      });
      await tx.technicianServiceArea.create({
        data: {
          technicianId: profile.id,
          locality: demo.locality,
          city: demo.city,
          latitude: demo.latitude,
          longitude: demo.longitude,
          radiusKm: 15,
        },
      });
      await tx.technicianAvailability.createMany({
        data: availabilityPatterns[demo.availabilityPattern].map((slot) => ({
          technicianId: profile.id,
          ...slot,
          isAvailable: true,
        })),
      });
      await tx.technicianVerificationReview.create({
        data: {
          technicianId: profile.id,
          reviewerId: primaryAdmin.id,
          status: ListingStatus.APPROVED,
          note: "Fictional presentation profile. Listing review only; not a business verification.",
        },
      });
    });
  }

  console.log(
    `Seeded ${presentationTechnicians.length} fictional technicians, 2 presentation admins, and the 5-category service catalog.`,
  );
}

main()
  .catch((error: unknown) => {
    console.error("Database seed failed", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
