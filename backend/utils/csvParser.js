const fs = require('fs');
const { parse } = require('csv-parse');

/**
 * Parse a CSV file and return normalized material objects.
 * Features strict validation, error collection, and streaming to handle large datasets.
 */
async function processCsvFile(filePath) {
  return new Promise((resolve, reject) => {
    const materials = [];
    const validationErrors = [];
    let rowNumber = 1; // row 1 is headers
    let headersValidated = false;
    
    // Using current backend field names for compatibility
    const requiredHeaders = ['Material_Code', 'Description', 'CPSE'];

    fs.createReadStream(filePath)
      .pipe(parse({
        columns: true,
        skip_empty_lines: true,
        trim: true,
        relax_column_count: true
      }))
      .on('headers', (headers) => {
        // Find alternative headers based on variations in dataset
        const hasCode = headers.some(h => ['Material_Code', 'material_code', 'Code'].includes(h));
        const hasDesc = headers.some(h => ['Description', 'description', 'Desc'].includes(h));
        const hasCpse = headers.some(h => ['CPSE', 'cpse', 'CPSE Name', 'Organization'].includes(h));

        if (!hasCode || !hasDesc || !hasCpse) {
          reject(new Error(`Missing required CSV headers. Ensure Material_Code, Description, and CPSE exist.`));
        }
        headersValidated = true;
      })
      .on('data', (row) => {
        rowNumber++;
        
        const material = {
          original_code: (row['Material_Code'] || row['material_code'] || row['Code'] || '').trim(),
          description:   (row['Description'] || row['description'] || row['Desc'] || '').trim(),
          cpse:          (row['CPSE'] || row['cpse'] || row['CPSE Name'] || row['Organization'] || 'Unknown').trim(),
          specifications:(row['Specifications'] || row['specifications'] || row['Specs'] || '').trim(),
          uom:           (row['UOM'] || row['uom'] || row['Unit'] || 'Piece').trim(),
          quantity:      null,
          supplier:      (row['Supplier'] || row['supplier'] || '').trim(),
          last_procured: row['Last_Procured_Date'] || row['last_procured'] || null
        };

        const rowErrors = [];

        if (!material.original_code) rowErrors.push('Missing Material_Code');
        if (!material.description)   rowErrors.push('Missing Description');

        // Validate Qty
        const rawQty = (row['Qty'] || row['quantity'] || '').trim();
        if (rawQty) {
          const parsedQty = Number(rawQty);
          if (isNaN(parsedQty)) {
            rowErrors.push(`Invalid non-numeric Qty: '${rawQty}'`);
          } else {
            material.quantity = parsedQty;
          }
        } else {
          material.quantity = 0;
        }

        if (rowErrors.length > 0) {
          validationErrors.push({ rowNumber, rowData: row, errors: rowErrors });
        } else {
          materials.push(material);
        }
      })
      .on('end', () => {
        materials.validationErrors = validationErrors;
        resolve(materials);
      })
      .on('error', (error) => reject(error));
  });
}

function validateMaterial(material) {
  const errors = [];
  if (!material.original_code) errors.push('Missing Material_Code');
  if (!material.description)   errors.push('Missing Description');
  return errors;
}

module.exports = { processCsvFile, validateMaterial };
