// Seed data for Om Medical Store — Field Representative Order Booking App

window.OMS_SEED_DATA = {
  storeInfo: {
    name: "Om Medical Store",
    tagline: "Wholesale & Field Order Booking",
    phone: "+91 98200 11223",
    address: "Main Market Road, Near City Hospital",
    dlNumber: "MH-THN-123456",
    gstin: "27AABCO1234F1Z5"
  },

  users: [
    {
      id: "owner-1",
      name: "Om Medical Owner",
      username: "owner",
      phone: "9820011223",
      role: "owner",
      territory: "Head Office",
      defaultPass: "owner123",
      active: true
    },
    {
      id: "rep-1",
      name: "Rajesh Kumar",
      username: "rajesh",
      phone: "9811122334",
      role: "rep",
      territory: "North Zone",
      defaultPass: "rep123",
      active: true
    },
    {
      id: "rep-2",
      name: "Amit Verma",
      username: "amit",
      phone: "9822233445",
      role: "rep",
      territory: "Central Market",
      defaultPass: "rep123",
      active: true
    },
    {
      id: "rep-3",
      name: "Priya Sharma",
      username: "priya",
      phone: "9833344556",
      role: "rep",
      territory: "East Highway",
      defaultPass: "rep123",
      active: true
    }
  ],

  partnerStores: [
    {
      id: "st-1",
      name: "Shree Ganesh Chemist",
      contact: "Mahesh Patel",
      phone: "9845011220",
      area: "North Zone",
      address: "Shop 4, Station Road, Sector 2",
      dlNumber: "DL-N-4021",
      gstin: "27ABCPS1122K1Z1",
      creditLimit: 50000,
      repId: "rep-1",
      active: true
    },
    {
      id: "st-2",
      name: "LifeCare Medical & General",
      contact: "Suresh Nair",
      phone: "9845022331",
      area: "North Zone",
      address: "Plot 12, Shanti Nagar Crossing",
      dlNumber: "DL-N-4088",
      gstin: "27ABCPL2233M1Z4",
      creditLimit: 75000,
      repId: "rep-1",
      active: true
    },
    {
      id: "st-3",
      name: "Apex Pharma Hub",
      contact: "Deepak Joshi",
      phone: "9845033442",
      area: "Central Market",
      address: "18, Main Bazaar, Opp. Civil Hospital",
      dlNumber: "DL-C-5102",
      gstin: "27ABCPA3344P1Z8",
      creditLimit: 100000,
      repId: "rep-2",
      active: true
    },
    {
      id: "st-4",
      name: "Janata Drug House",
      contact: "Ramesh Gupta",
      phone: "9845044553",
      area: "Central Market",
      address: "Near Bus Stand, Shop 9",
      dlNumber: "DL-C-5190",
      gstin: "27ABCPJ4455Q1Z2",
      creditLimit: 40000,
      repId: "rep-2",
      active: true
    },
    {
      id: "st-5",
      name: "New Wellness Pharmacy",
      contact: "Anita Desai",
      phone: "9845055664",
      area: "East Highway",
      address: "Sunrise Plaza, Ground Floor, NH-4",
      dlNumber: "DL-E-6204",
      gstin: "27ABCPW5566R1Z9",
      creditLimit: 60000,
      repId: "rep-3",
      active: true
    },
    {
      id: "st-6",
      name: "HealthFirst Medicos",
      contact: "Vikram Singh",
      phone: "9845066775",
      area: "East Highway",
      address: "Metro Complex, Gate 2",
      dlNumber: "DL-E-6271",
      gstin: "27ABCPH6677S1Z6",
      creditLimit: 55000,
      repId: "rep-3",
      active: true
    }
  ],

  medicines: [
    {
      id: "med-1",
      name: "Dolo 650 Tablet",
      composition: "Paracetamol 650mg",
      manufacturer: "Micro Labs",
      category: "Fever & Pain",
      packSize: "15 Tabs/Strip",
      batch: "DL26A1",
      expiry: "2028-04",
      mrp: 34.00,
      rate: 25.50,
      gst: 12,
      scheme: "10+1",
      stock: 240,
      reorderLevel: 50
    },
    {
      id: "med-2",
      name: "Augmentin 625 Duo",
      composition: "Amoxycillin 500mg + Clavulanic Acid 125mg",
      manufacturer: "GSK",
      category: "Antibiotics",
      packSize: "10 Tabs/Strip",
      batch: "AG26B4",
      expiry: "2027-11",
      mrp: 204.50,
      rate: 158.00,
      gst: 12,
      scheme: "",
      stock: 85,
      reorderLevel: 25
    },
    {
      id: "med-3",
      name: "Pan-D Capsule",
      composition: "Pantoprazole 40mg + Domperidone 30mg",
      manufacturer: "Alkem Labs",
      category: "Gastro",
      packSize: "15 Caps/Strip",
      batch: "PD26C2",
      expiry: "2028-02",
      mrp: 219.00,
      rate: 162.00,
      gst: 12,
      scheme: "10+2",
      stock: 130,
      reorderLevel: 30
    },
    {
      id: "med-4",
      name: "Azithral 500 Tablet",
      composition: "Azithromycin 500mg",
      manufacturer: "Alembic",
      category: "Antibiotics",
      packSize: "5 Tabs/Strip",
      batch: "AZ26A9",
      expiry: "2027-09",
      mrp: 131.50,
      rate: 99.00,
      gst: 12,
      scheme: "10+1",
      stock: 16,
      reorderLevel: 25
    },
    {
      id: "med-5",
      name: "Montair LC Tablet",
      composition: "Montelukast 10mg + Levocetirizine 5mg",
      manufacturer: "Cipla",
      category: "Allergy & Cold",
      packSize: "15 Tabs/Strip",
      batch: "ML26D3",
      expiry: "2028-01",
      mrp: 315.00,
      rate: 238.00,
      gst: 12,
      scheme: "",
      stock: 64,
      reorderLevel: 20
    },
    {
      id: "med-6",
      name: "Glycomet-GP 1",
      composition: "Glimepiride 1mg + Metformin 500mg",
      manufacturer: "USV",
      category: "Diabetes",
      packSize: "15 Tabs/Strip",
      batch: "GG26E1",
      expiry: "2028-06",
      mrp: 186.00,
      rate: 141.00,
      gst: 12,
      scheme: "20+1",
      stock: 92,
      reorderLevel: 20
    },
    {
      id: "med-7",
      name: "Telma 40 Tablet",
      composition: "Telmisartan 40mg",
      manufacturer: "Glenmark",
      category: "Cardiac",
      packSize: "15 Tabs/Strip",
      batch: "TM26F7",
      expiry: "2028-03",
      mrp: 245.00,
      rate: 186.00,
      gst: 12,
      scheme: "",
      stock: 12,
      reorderLevel: 20
    },
    {
      id: "med-8",
      name: "Shelcal 500 Tablet",
      composition: "Calcium 500mg + Vitamin D3 250IU",
      manufacturer: "Torrent Pharma",
      category: "Vitamins",
      packSize: "15 Tabs/Strip",
      batch: "SC26G5",
      expiry: "2028-08",
      mrp: 144.00,
      rate: 108.00,
      gst: 12,
      scheme: "10+1",
      stock: 175,
      reorderLevel: 30
    },
    {
      id: "med-9",
      name: "Ascoril LS Syrup",
      composition: "Ambroxol + Levosalbutamol + Guaiphenesin",
      manufacturer: "Glenmark",
      category: "Syrups",
      packSize: "100ml Bottle",
      batch: "AL26H2",
      expiry: "2027-10",
      mrp: 146.00,
      rate: 109.50,
      gst: 12,
      scheme: "12+1",
      stock: 54,
      reorderLevel: 20
    },
    {
      id: "med-10",
      name: "Combiflam Tablet",
      composition: "Ibuprofen 400mg + Paracetamol 325mg",
      manufacturer: "Sanofi",
      category: "Fever & Pain",
      packSize: "20 Tabs/Strip",
      batch: "CF26J4",
      expiry: "2028-05",
      mrp: 48.00,
      rate: 36.00,
      gst: 12,
      scheme: "10+1",
      stock: 190,
      reorderLevel: 40
    },
    {
      id: "med-11",
      name: "Becosules Capsules",
      composition: "B-Complex Forte + Vitamin C",
      manufacturer: "Pfizer",
      category: "Vitamins",
      packSize: "20 Caps/Strip",
      batch: "BC26K8",
      expiry: "2027-12",
      mrp: 60.50,
      rate: 46.00,
      gst: 12,
      scheme: "",
      stock: 210,
      reorderLevel: 35
    },
    {
      id: "med-12",
      name: "Allegra 120mg Tablet",
      composition: "Fexofenadine 120mg",
      manufacturer: "Sanofi",
      category: "Allergy & Cold",
      packSize: "10 Tabs/Strip",
      batch: "FL26L1",
      expiry: "2028-02",
      mrp: 249.00,
      rate: 189.00,
      gst: 12,
      scheme: "",
      stock: 0,
      reorderLevel: 15
    },
    {
      id: "med-13",
      name: "Digene Gel Mint",
      composition: "Antacid & Anti-Gas Liquid",
      manufacturer: "Abbott",
      category: "Gastro",
      packSize: "200ml Bottle",
      batch: "DG26M6",
      expiry: "2028-07",
      mrp: 168.00,
      rate: 128.00,
      gst: 12,
      scheme: "10+1",
      stock: 72,
      reorderLevel: 18
    },
    {
      id: "med-14",
      name: "Crocin Advance 500",
      composition: "Paracetamol 500mg Optizorb",
      manufacturer: "Haleon",
      category: "Fever & Pain",
      packSize: "20 Tabs/Strip",
      batch: "CA26N3",
      expiry: "2028-09",
      mrp: 24.00,
      rate: 18.20,
      gst: 12,
      scheme: "",
      stock: 15,
      reorderLevel: 30
    }
  ],

  buildInitialOrders() {
    const now = Date.now();
    const day = 86400000;
    const iso = (offsetDays, hour = 10) => {
      const d = new Date(now - offsetDays * day);
      d.setHours(hour, 25, 0, 0);
      return d.toISOString();
    };
    const dateOnly = (offsetDaysFromNow) => {
      const d = new Date(now + offsetDaysFromNow * day);
      return d.toISOString().slice(0, 10);
    };

    const makeOrder = (id, storeId, repId, status, paymentMode, discountPct, daysAgo, items, notes = "") => {
      const detailedItems = items.map(it => {
        const med = this.medicines.find(m => m.id === it.medId);
        const lineSub = +(med.rate * it.qty).toFixed(2);
        return {
          medicineId: med.id,
          name: med.name,
          packSize: med.packSize,
          qty: it.qty,
          freeQty: it.freeQty || 0,
          rate: med.rate,
          gst: med.gst,
          lineSubtotal: lineSub,
          lineGst: +(lineSub * (1 - discountPct / 100) * (med.gst / 100)).toFixed(2)
        };
      });
      const subtotal = +detailedItems.reduce((s, i) => s + i.lineSubtotal, 0).toFixed(2);
      const discountAmount = +(subtotal * (discountPct / 100)).toFixed(2);
      const gstAmount = +detailedItems.reduce((s, i) => s + i.lineGst, 0).toFixed(2);
      const netTotal = +(subtotal - discountAmount + gstAmount).toFixed(2);
      return {
        id,
        storeId,
        bookedById: repId,
        status,
        paymentMode,
        subtotal,
        discountPct,
        discountAmount,
        gstAmount,
        netTotal,
        expectedDate: dateOnly(Math.max(0, 1 - daysAgo)),
        notes,
        items: detailedItems,
        createdAt: iso(daysAgo, 11 + (daysAgo % 4)),
        updatedAt: iso(Math.max(0, daysAgo - 1), 15)
      };
    };

    return [
      makeOrder("OMS-2026-1001", "st-1", "rep-1", "delivered", "credit", 2, 5, [
        { medId: "med-1", qty: 30, freeQty: 3 },
        { medId: "med-3", qty: 10, freeQty: 2 },
        { medId: "med-8", qty: 15, freeQty: 1 }
      ], "Delivered in evening slot."),
      makeOrder("OMS-2026-1002", "st-3", "rep-2", "dispatched", "upi", 3, 3, [
        { medId: "med-2", qty: 12 },
        { medId: "med-5", qty: 10 },
        { medId: "med-6", qty: 20, freeQty: 1 }
      ], "Send with afternoon van."),
      makeOrder("OMS-2026-1003", "st-5", "rep-3", "confirmed", "credit", 0, 2, [
        { medId: "med-9", qty: 12, freeQty: 1 },
        { medId: "med-10", qty: 25, freeQty: 2 },
        { medId: "med-11", qty: 20 }
      ], "Urgent stock for weekend."),
      makeOrder("OMS-2026-1004", "st-2", "rep-1", "pending", "cash", 2, 0, [
        { medId: "med-1", qty: 20, freeQty: 2 },
        { medId: "med-4", qty: 10, freeQty: 1 },
        { medId: "med-13", qty: 10, freeQty: 1 }
      ], "Call before dispatch."),
      makeOrder("OMS-2026-1005", "st-4", "rep-2", "pending", "upi", 0, 0, [
        { medId: "med-7", qty: 8 },
        { medId: "med-3", qty: 15, freeQty: 2 },
        { medId: "med-10", qty: 10, freeQty: 1 }
      ], "Requested fresh batch expiry > 2027.")
    ];
  }
};
