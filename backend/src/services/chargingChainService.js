const { calculateCharging } = require('./chargingCalculationService');

const numEqual = (a, b) => {
    if (a === null || a === undefined) return b === null || b === undefined;
    if (b === null || b === undefined) return false;
    return Number(a) === Number(b);
};

/**
 * Find the actual previous COMPLETED charging cycle for a vehicle
 * strictly before the given cycle in chronological order (created_at, id).
 */
async function findPreviousCompletedCycle(tx, cycle) {
    return tx.chargingCycle.findFirst({
        where: {
            vehicleId: cycle.vehicleId,
            status: 'COMPLETED',
            id: { not: cycle.id },
            OR: [
                { created_at: { lt: cycle.created_at } },
                { created_at: cycle.created_at, id: { lt: cycle.id } }
            ]
        },
        orderBy: [{ created_at: 'desc' }, { id: 'desc' }]
    });
}

/**
 * Recalculates previous_odometer, distance, and derived energy/cost metrics
 * for ALL non-cancelled charging cycles of a vehicle in chronological order.
 *
 * Ensures that any edit, deletion, cancellation, or previously stale data
 * is brought 100% into sync.
 */
async function recalculateVehicleChain(tx, vehicleId) {
    const cycles = await tx.chargingCycle.findMany({
        where: {
            vehicleId: parseInt(vehicleId, 10),
            status: { not: 'CANCELLED' }
        },
        include: { vehicle: true },
        orderBy: [{ created_at: 'asc' }, { id: 'asc' }]
    });

    let lastCompletedOdometer = null;
    const updatedRecords = [];

    for (const c of cycles) {
        const expectedPrevOdo = lastCompletedOdometer;
        let expectedData = {
            previous_odometer: expectedPrevOdo,
            distance: null
        };

        const canCalculateDistance = expectedPrevOdo !== null && c.odometer >= expectedPrevOdo;
        if (canCalculateDistance) {
            expectedData.distance = c.odometer - expectedPrevOdo;
        }

        if (
            c.status === 'COMPLETED' &&
            c.soc_after !== null &&
            c.soc_after !== undefined &&
            (expectedPrevOdo === null || c.odometer >= expectedPrevOdo)
        ) {
            const vehicleSnapshot = {
                kapasitas_baterai: c.battery_capacity_snapshot || c.vehicle.kapasitas_baterai
            };
            const tariffSnapshot = {
                harga_per_kwh: c.electricity_tariff_snapshot
            };
            const previousCharging = expectedPrevOdo !== null ? { odometer: expectedPrevOdo } : null;
            const currentCharging = {
                soc_before: parseFloat(c.soc_before),
                soc_after: parseFloat(c.soc_after),
                odometer: parseInt(c.odometer, 10),
                dashboard_consumption: parseFloat(c.dashboard_consumption)
            };

            try {
                const calcResult = calculateCharging(
                    vehicleSnapshot,
                    previousCharging,
                    currentCharging,
                    tariffSnapshot
                );
                expectedData = {
                    previous_odometer: expectedPrevOdo,
                    distance: calcResult.distance,
                    soc_added: calcResult.soc_added,
                    estimated_battery_energy_added: calcResult.estimated_battery_energy_added,
                    estimated_vehicle_energy: calcResult.estimated_vehicle_energy,
                    estimated_charging_cost: calcResult.estimated_charging_cost,
                    estimated_energy_cost: calcResult.estimated_energy_cost,
                    cost_per_km: calcResult.cost_per_km
                };
            } catch (err) {
                console.warn(`[ChargingChain] Skipping metric recalculation for cycle #${c.id}: ${err.message}`);
            }
        }

        const hasChanges = Object.keys(expectedData).some((key) => !numEqual(c[key], expectedData[key]));

        if (hasChanges) {
            const updated = await tx.chargingCycle.update({
                where: { id: c.id },
                data: expectedData
            });
            updatedRecords.push({ oldCycle: c, newCycle: updated });
        }

        if (c.status === 'COMPLETED') {
            lastCompletedOdometer = c.odometer;
        }
    }

    return updatedRecords;
}

/**
 * Syncs all vehicles' charging chains (used on server startup to repair any stale rows).
 */
async function recalculateAllVehicles(prismaClient) {
    const vehicleGroups = await prismaClient.chargingCycle.findMany({
        distinct: ['vehicleId'],
        select: { vehicleId: true }
    });

    let totalUpdated = 0;
    for (const { vehicleId } of vehicleGroups) {
        try {
            const updated = await recalculateVehicleChain(prismaClient, vehicleId);
            totalUpdated += updated.length;
        } catch (err) {
            console.error(`[ChargingSync] Failed to sync vehicle #${vehicleId}:`, err.message);
        }
    }

    console.log(`[ChargingSync] Verified ${vehicleGroups.length} vehicle(s), repaired ${totalUpdated} charging cycle(s).`);
    return { vehiclesChecked: vehicleGroups.length, cyclesUpdated: totalUpdated };
}

module.exports = {
    findPreviousCompletedCycle,
    recalculateVehicleChain,
    recalculateAllVehicles
};
