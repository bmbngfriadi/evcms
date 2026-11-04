const prisma = require('../prisma');
const ExcelJS = require('exceljs');
const fs = require('fs');
const path = require('path');
const sizeOf = require('image-size').imageSize || require('image-size');

exports.getReportData = async (req, res, next) => {
    try {
        const { startDate, endDate } = req.query;
        const where = { status: 'COMPLETED' };

        if (startDate || endDate) {
            where.tanggal = {};
            if (startDate) {
                where.tanggal.gte = new Date(`${startDate}T00:00:00.000Z`);
            }
            if (endDate) {
                where.tanggal.lte = new Date(`${endDate}T23:59:59.999Z`);
            }
        }

        const chargingData = await prisma.chargingCycle.findMany({
            where,
            include: { vehicle: true }
        });

        // Basic aggregation by vehicle
        const aggregated = {};
        let totalEnergy = 0;
        let totalCost = 0;

        chargingData.forEach(c => {
            const vKode = c.vehicle.kode;
            if (!aggregated[vKode]) {
                aggregated[vKode] = { 
                    vehicle_kode: vKode,
                    nomor_polisi: c.vehicle.nomor_polisi,
                    total_distance: 0,
                    total_energy: 0,
                    total_cost: 0,
                    charge_count: 0
                };
            }
            aggregated[vKode].total_distance += (c.distance || 0);
            aggregated[vKode].total_energy += parseFloat(c.estimated_battery_energy_added || 0);
            aggregated[vKode].total_cost += parseFloat(c.estimated_charging_cost || 0);
            aggregated[vKode].charge_count += 1;

            totalEnergy += parseFloat(c.estimated_battery_energy_added || 0);
            totalCost += parseFloat(c.estimated_charging_cost || 0);
        });

        res.json({
            success: true,
            data: {
                summary: { totalEnergy, totalCost, totalCycles: chargingData.length },
                byVehicle: Object.values(aggregated)
            }
        });
    } catch (error) {
        next(error);
    }
};

exports.exportExcel = async (req, res, next) => {
    try {
        const { startDate, endDate } = req.query;
        const where = { status: 'COMPLETED' };

        if (startDate || endDate) {
            where.tanggal = {};
            if (startDate) {
                where.tanggal.gte = new Date(`${startDate}T00:00:00.000Z`);
            }
            if (endDate) {
                where.tanggal.lte = new Date(`${endDate}T23:59:59.999Z`);
            }
        }

        const chargingData = await prisma.chargingCycle.findMany({
            where,
            include: { 
                vehicle: true,
                evidences: true 
            },
            orderBy: { waktu_selesai: 'desc' }
        });

        // get users for operator
        const users = await prisma.user.findMany({ select: { id: true, name: true } });
        const userMap = {};
        users.forEach(u => userMap[u.id] = u.name);

        const workbook = new ExcelJS.Workbook();
        workbook.creator = req.user.name;
        workbook.created = new Date();

        const sheet = workbook.addWorksheet('Laporan Detail Charging');

        // 1. HEADER: User details
        sheet.mergeCells('A1:G1');
        sheet.getCell('A1').value = 'LAPORAN DETAIL SIKLUS CHARGING KENDARAAN LISTRIK';
        sheet.getCell('A1').font = { size: 16, bold: true, color: { argb: 'FF000000' } };
        
        sheet.getCell('A3').value = 'Diekstrak Oleh:';
        sheet.getCell('B3').value = req.user.name;
        sheet.getCell('A4').value = 'Role:';
        sheet.getCell('B4').value = req.user.role ? (typeof req.user.role === 'object' ? req.user.role.name : req.user.role) : '-';
        sheet.getCell('A5').value = 'Waktu Ekstrak:';
        sheet.getCell('B5').value = new Date().toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' });
        sheet.getCell('A6').value = 'Total Data:';
        sheet.getCell('B6').value = `${chargingData.length} Siklus Selesai`;
        sheet.getCell('A7').value = 'Periode:';
        const periodeLabel = (startDate && endDate) 
            ? `${startDate} s/d ${endDate}` 
            : (startDate ? `Mulai ${startDate}` : (endDate ? `Sampai ${endDate}` : 'Semua Periode'));
        sheet.getCell('B7').value = periodeLabel;

        ['A3','A4','A5','A6','A7'].forEach(c => {
            sheet.getCell(c).font = { bold: true };
        });

        // 2. Table Headers
        const headers = [
            'No', 'Waktu Mulai', 'Waktu Selesai', 'Kode Kendaraan', 'Nomor Polisi', 'Odometer (km)', 'Jarak (km)', 
            'Dash Cons (kWh/100km)', 'SOC Before', 'SOC After', 'SOC Added', 
            'Est. Battery Energy (kWh)', 'Est. Vehicle Energy (kWh)', 'Tarif (Rp/kWh)', 
            'Est. Biaya Charging', 'Est. Biaya Energi', 'Cost/km', 'Operator Start', 'Operator End',
            'Foto SOC Before', 'Foto SOC After'
        ];
        
        const headerRow = sheet.getRow(8);
        headers.forEach((h, i) => {
            const cell = headerRow.getCell(i + 1);
            cell.value = h;
            cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF111827' } }; // Dark gray/black
            cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
            cell.border = { top: {style:'thin'}, left: {style:'thin'}, bottom: {style:'thin'}, right: {style:'thin'} };
        });

        // Set proportional column widths
        sheet.columns = [
            { width: 5 },  // No
            { width: 20 }, // Waktu Mulai
            { width: 20 }, // Waktu Selesai
            { width: 15 }, // Kode Kendaraan
            { width: 15 }, // Nomor Polisi
            { width: 15 }, // Odo
            { width: 12 }, // Jarak
            { width: 18 }, // Dash Cons
            { width: 12 }, // SOC Before
            { width: 12 }, // SOC After
            { width: 12 }, // SOC Added
            { width: 15 }, // Est Batt
            { width: 15 }, // Est Veh
            { width: 15 }, // Tarif
            { width: 20 }, // Biaya Charg
            { width: 20 }, // Biaya Ener
            { width: 15 }, // Cost/km
            { width: 20 }, // Operator Start
            { width: 20 }, // Operator End
            { width: 45 }, // Foto 1
            { width: 45 }  // Foto 2
        ];

        let currentRow = 9;
        
        const cellWidthPx = 330;
        const cellHeightPx = 240;
        const maxW = 210;
        const maxH = 175;

        // Helper to add image (center fit within the cell)
        const addImg = (filepath, colIndex) => {
            try {
                if (!filepath) return false;
                const fileName = filepath.split('/').pop();
                const uploadDir = process.env.UPLOAD_DIR || 'uploads';
                const fullPath = path.resolve(__dirname, '..', '..', uploadDir, fileName);
                
                if (fs.existsSync(fullPath)) {
                    const dimensions = sizeOf(fs.readFileSync(fullPath));
                    if (!dimensions || !dimensions.width || !dimensions.height) return false;

                    const ext = path.extname(fullPath).toLowerCase().substring(1);
                    const imageId = workbook.addImage({
                        filename: fullPath,
                        extension: ext === 'png' ? 'png' : 'jpeg',
                    });
                    
                    let imgW = dimensions.width;
                    let imgH = dimensions.height;
                    const ratio = imgW / imgH;

                    if (imgW > maxW) {
                        imgW = maxW;
                        imgH = imgW / ratio;
                    }
                    if (imgH > maxH) {
                        imgH = maxH;
                        imgW = imgH * ratio;
                    }

                    // Menghitung offset agar gambar persis di tengah sel (center fit)
                    // dan tidak pernah memotong batas sel atau baris bawah
                    const colOffset = Math.max(0.02, (cellWidthPx - imgW) / (2 * cellWidthPx));
                    const rowOffset = Math.max(0.02, (cellHeightPx - imgH) / (2 * cellHeightPx));

                    sheet.addImage(imageId, {
                        tl: { col: colIndex + colOffset, row: (currentRow - 1) + rowOffset },
                        ext: { width: Math.round(imgW), height: Math.round(imgH) },
                        editAs: 'twoCell'
                    });
                    return true;
                }
            } catch (e) {
                console.error('Error attaching image', e);
            }
            return false;
        };

        const firstDataRow = 9;

        for (let i = 0; i < chargingData.length; i++) {
            const data = chargingData[i];
            const row = sheet.getRow(currentRow);
            
            row.height = 180; // 180 points high for images to be very visible
            
            row.getCell(1).value = i + 1;
            row.getCell(2).value = new Date(data.waktu_mulai).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' });
            row.getCell(3).value = data.waktu_selesai ? new Date(data.waktu_selesai).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' }) : '-';
            row.getCell(4).value = data.vehicle.kode;
            row.getCell(5).value = data.vehicle.nomor_polisi;
            row.getCell(6).value = data.odometer;
            row.getCell(7).value = data.distance !== null && data.distance !== undefined ? Number(data.distance) : 0;
            row.getCell(8).value = parseFloat(data.dashboard_consumption) || 0;
            row.getCell(9).value = `${parseFloat(data.soc_before)}%`;
            row.getCell(10).value = data.soc_after ? `${parseFloat(data.soc_after)}%` : '-';
            row.getCell(11).value = data.soc_added ? `${parseFloat(data.soc_added)}%` : '-';
            row.getCell(12).value = data.estimated_battery_energy_added ? parseFloat(data.estimated_battery_energy_added) : 0;
            row.getCell(13).value = data.estimated_vehicle_energy ? parseFloat(data.estimated_vehicle_energy) : 0;
            row.getCell(14).value = data.electricity_tariff_snapshot ? parseFloat(data.electricity_tariff_snapshot) : 0;
            row.getCell(15).value = data.estimated_charging_cost ? parseFloat(data.estimated_charging_cost) : 0;
            row.getCell(16).value = data.estimated_energy_cost ? parseFloat(data.estimated_energy_cost) : 0;
            row.getCell(17).value = data.cost_per_km ? parseFloat(data.cost_per_km) : 0;

            // Find evidence images
            const socBeforeImg = data.evidences.find(e => e.type === 'SOC_BEFORE' || e.type === 'DASHBOARD');
            const socAfterImg = data.evidences.find(e => e.type === 'SOC_AFTER');

            // Operator Start: ID user yang membuat/memulai sesi
            const startOpId = data.operatorId;
            row.getCell(18).value = startOpId && userMap[startOpId] ? userMap[startOpId] : '-';

            // Operator End: prioritaskan operatorEndId, atau siapa yang mengunggah evidence SOC_AFTER, atau fallback ke operatorId jika completed
            const endOpId = data.operatorEndId 
                || (socAfterImg && socAfterImg.uploaded_by ? socAfterImg.uploaded_by : (data.status === 'COMPLETED' ? data.operatorId : null));
            row.getCell(19).value = endOpId && userMap[endOpId] ? userMap[endOpId] : '-';

            // Add images (colIndex is 0-based: col 20 -> 19, col 21 -> 20)
            const hasBefore = addImg(socBeforeImg ? socBeforeImg.filepath : null, 19);
            row.getCell(20).value = hasBefore ? '' : '-';

            const hasAfter = addImg(socAfterImg ? socAfterImg.filepath : null, 20);
            row.getCell(21).value = hasAfter ? '' : '-';

            // style formatting
            for(let c=1; c<=21; c++){
                const cell = row.getCell(c);
                cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
                cell.border = { top: {style:'thin'}, left: {style:'thin'}, bottom: {style:'thin'}, right: {style:'thin'} };
            }
            
            // Format numbers and currency
            row.getCell(7).numFmt = '#,##0';
            row.getCell(8).numFmt = '0.00';
            row.getCell(12).numFmt = '#,##0.00';
            row.getCell(13).numFmt = '#,##0.00';
            row.getCell(14).numFmt = '"Rp"#,##0.00';
            row.getCell(15).numFmt = '"Rp"#,##0.00';
            row.getCell(16).numFmt = '"Rp"#,##0.00';
            row.getCell(17).numFmt = '"Rp"#,##0.00';

            currentRow++;
        }

        const lastDataRow = currentRow - 1;

        if (chargingData.length === 0) {
            const emptyRow = sheet.getRow(9);
            sheet.mergeCells('A9:U9');
            const emptyCell = emptyRow.getCell(1);
            emptyCell.value = 'Tidak ada data untuk periode ini';
            emptyCell.alignment = { vertical: 'middle', horizontal: 'center' };
            emptyCell.font = { italic: true, color: { argb: 'FF64748B' } };
            emptyRow.height = 30;
        } else {
            // Aktifkan AutoFilter pada tabel data (A8 sampai U{lastDataRow})
            // Sehingga user bisa filter plat / nopol kendaraan (misal: BYD-HITAM) atau tanggal langsung di Excel
            sheet.autoFilter = `A8:U${lastDataRow}`;

            // Tambahkan baris TOTAL di bawah data terakhir
            const totalRow = sheet.getRow(currentRow);
            totalRow.height = 28;

            sheet.mergeCells(`A${currentRow}:F${currentRow}`);
            const totalLabel = totalRow.getCell(1);
            totalLabel.value = 'TOTAL';
            totalLabel.font = { bold: true, size: 11, color: { argb: 'FF111827' } };
            totalLabel.alignment = { vertical: 'middle', horizontal: 'center' };

            // Pre-kalkulasi nilai awal untuk result formula (berguna untuk viewer Excel)
            const initialDistance = chargingData.reduce((acc, c) => acc + (c.distance || 0), 0);
            const initialBatteryEnergy = chargingData.reduce((acc, c) => acc + (parseFloat(c.estimated_battery_energy_added) || 0), 0);
            const initialVehicleEnergy = chargingData.reduce((acc, c) => acc + (parseFloat(c.estimated_vehicle_energy) || 0), 0);
            const initialChargingCost = chargingData.reduce((acc, c) => acc + (parseFloat(c.estimated_charging_cost) || 0), 0);
            const initialEnergyCost = chargingData.reduce((acc, c) => acc + (parseFloat(c.estimated_energy_cost) || 0), 0);
            const initialCostPerKm = initialDistance > 0 ? (initialEnergyCost / initialDistance) : 0;
            const countDashCons = chargingData.filter(c => c.dashboard_consumption).length;
            const initialAvgDashCons = countDashCons > 0 
                ? chargingData.reduce((acc, c) => acc + (parseFloat(c.dashboard_consumption) || 0), 0) / countDashCons 
                : 0;

            // Menggunakan rumus SUBTOTAL(109, ...) untuk SUM yang secara otomatis
            // HANYA menghitung baris yang tampil saat user memfilter data (misal berdasarkan Nomor Polisi / Plat Kendaraan atau Tanggal)
            
            // Col 7 (G): Jarak (km)
            const cellJarak = totalRow.getCell(7);
            cellJarak.value = { formula: `SUBTOTAL(109, G${firstDataRow}:G${lastDataRow})`, result: initialDistance };
            cellJarak.numFmt = '#,##0';

            // Col 8 (H): Dash Cons (kWh/100km) -> Rata-rata dari baris yang terlihat
            const cellDashCons = totalRow.getCell(8);
            cellDashCons.value = { formula: `IFERROR(SUBTOTAL(101, H${firstDataRow}:H${lastDataRow}), 0)`, result: initialAvgDashCons };
            cellDashCons.numFmt = '0.00';

            totalRow.getCell(9).value = '-';
            totalRow.getCell(10).value = '-';
            totalRow.getCell(11).value = '-';

            // Col 12 (L): Est. Battery Energy (kWh)
            const cellBatt = totalRow.getCell(12);
            cellBatt.value = { formula: `SUBTOTAL(109, L${firstDataRow}:L${lastDataRow})`, result: initialBatteryEnergy };
            cellBatt.numFmt = '#,##0.00';

            // Col 13 (M): Est. Vehicle Energy (kWh)
            const cellVeh = totalRow.getCell(13);
            cellVeh.value = { formula: `SUBTOTAL(109, M${firstDataRow}:M${lastDataRow})`, result: initialVehicleEnergy };
            cellVeh.numFmt = '#,##0.00';

            totalRow.getCell(14).value = '-';

            // Col 15 (O): Est. Biaya Charging (Rp)
            const cellChargingCost = totalRow.getCell(15);
            cellChargingCost.value = { formula: `SUBTOTAL(109, O${firstDataRow}:O${lastDataRow})`, result: initialChargingCost };
            cellChargingCost.numFmt = '"Rp"#,##0.00';

            // Col 16 (P): Est. Biaya Energi (Rp)
            const cellEnergyCost = totalRow.getCell(16);
            cellEnergyCost.value = { formula: `SUBTOTAL(109, P${firstDataRow}:P${lastDataRow})`, result: initialEnergyCost };
            cellEnergyCost.numFmt = '"Rp"#,##0.00';

            // Col 17 (Q): Cost/km -> IFERROR(Biaya Energi visible / Jarak visible, 0)
            const cellCostKm = totalRow.getCell(17);
            cellCostKm.value = { formula: `IFERROR(P${currentRow}/G${currentRow}, 0)`, result: initialCostPerKm };
            cellCostKm.numFmt = '"Rp"#,##0.00';

            totalRow.getCell(18).value = '-'; // Operator Start
            totalRow.getCell(19).value = '-'; // Operator End
            totalRow.getCell(20).value = '-'; // Foto SOC Before
            totalRow.getCell(21).value = '-'; // Foto SOC After

            // Border ganda di bawah (double bottom border) untuk standar akuntansi laporan
            for (let c = 1; c <= 21; c++) {
                const cell = totalRow.getCell(c);
                cell.font = { bold: true, color: { argb: 'FF0F172A' } };
                cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
                cell.fill = { 
                    type: 'pattern', 
                    pattern: 'solid', 
                    fgColor: { argb: 'FFE2E8F0' } 
                };
                cell.border = { 
                    top: { style: 'thin' }, 
                    left: { style: 'thin' }, 
                    bottom: { style: 'double' }, 
                    right: { style: 'thin' } 
                };
            }
        }

        const filename = (startDate && endDate)
            ? `Laporan_EVCMS_${startDate}_sd_${endDate}.xlsx`
            : (startDate ? `Laporan_EVCMS_dari_${startDate}.xlsx` : `Laporan_EVCMS_${new Date().getTime()}.xlsx`);

        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        res.setHeader('Content-Disposition', `attachment; filename=${filename}`);

        await workbook.xlsx.write(res);
        res.end();
    } catch (error) {
        next(error);
    }
};
