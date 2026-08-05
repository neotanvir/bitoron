import { calculateDeliveryCharge } from "./index";

/**
 * Unit test assertions for Bangladeshi delivery zone fee calculation.
 */
export function runDeliveryZoneTests() {
  const testCases = [
    { district: "Dhaka", upazila: "Dhaka City (North)", expectedCharge: 70, expectedZone: "insideDhaka", name: "Dhaka City" },
    { district: "Dhaka", upazila: "Savar", expectedCharge: 100, expectedZone: "dhakaPeripheral", name: "Savar" },
    { district: "Dhaka", upazila: "Keraniganj", expectedCharge: 100, expectedZone: "dhakaPeripheral", name: "Keraniganj" },
    { district: "Narayanganj", upazila: "Narayanganj Sadar", expectedCharge: 100, expectedZone: "dhakaPeripheral", name: "Narayanganj" },
    { district: "Dhaka", upazila: "Dhamrai", expectedCharge: 130, expectedZone: "outsideDhaka", name: "Dhamrai" },
    { district: "Dhaka", upazila: "Dohar", expectedCharge: 130, expectedZone: "outsideDhaka", name: "Dohar" },
    { district: "Dhaka", upazila: "Nawabganj", expectedCharge: 130, expectedZone: "outsideDhaka", name: "Nawabganj" },
    { district: "Chattogram", upazila: "Panchlaish", expectedCharge: 130, expectedZone: "outsideDhaka", name: "Chattogram" },
  ];

  const results = testCases.map(({ district, upazila, expectedCharge, expectedZone, name }) => {
    const res = calculateDeliveryCharge(district, upazila);
    const passed = res.charge === expectedCharge && res.zoneType === expectedZone;
    return { name, district, upazila, expectedCharge, actualCharge: res.charge, passed };
  });

  return results;
}
