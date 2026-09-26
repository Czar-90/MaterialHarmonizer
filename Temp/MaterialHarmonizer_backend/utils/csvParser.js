const fs = require('fs');
const { parse } = require('csv-parse');

/**
 * Parse a CSV file and return normalized material objects
 */
async function processCsvFile(filePath) {
  return new Promise((resolve, reject) => {
    const materials = [];
    const validationErrors = [];
    let rowNumber = 1; // row 1 is headers
    let headersValidated = false;
    
    const requiredHeaders = ['Material_Code', 'Description', 'Sector', 'CPSE Name'];

    fs.createReadStream(filePath)
      .pipe(parse({
        columns: true,
        skip_empty_lines: true,
        trim: true,
        relax_column_count: true
      }))
      .on('headers', (headers) => {
        const missingHeaders = requiredHeaders.filter(h => !headers.includes(h));
        if (missingHeaders.length > 0) {
          reject(new Error(`Missing required CSV headers: ${missingHeaders.join(', ')}`));
        }
        headersValidated = true;
      })
      .on('data', (row) => {
        rowNumber++;
        
        // Fallback header validation if the 'headers' event isn't emitted
        if (!headersValidated) {
           const keys = Object.keys(row);
           const missingHeaders = requiredHeaders.filter(h => !keys.includes(h));
           if (missingHeaders.length > 0) {
             return reject(new Error(`Missing required CSV headers: ${missingHeaders.join(', ')}`));
           }
           headersValidated = true;
        }

        const material = {
          serial_number: (row['Serial Number'] || '').trim(),
          material_code: (row['Material_Code'] || '').trim(),
          description:   (row['Description'] || '').trim(),
          sector:        (row['Sector'] || '').trim(),
          cpse_name:     (row['CPSE Name'] || '').trim(),
          specifications:(row['Specifications'] || '').trim(),
          uom:           (row['UOM'] || '').trim(),
          quantity:      null,
          supplier:      (row['Supplier'] || '').trim()
        };

        const rowErrors = [];

        // Validate required fields
        if (!material.material_code) rowErrors.push('Missing Material_Code');
        if (!material.description)   rowErrors.push('Missing Description');
        if (!material.sector)        rowErrors.push('Missing Sector');
        if (!material.cpse_name)     rowErrors.push('Missing CPSE Name');

        // Validate Qty
        const rawQty = (row['Qty'] || '').trim();
        if (rawQty) {
          const parsedQty = Number(rawQty);
          if (isNaN(parsedQty)) {
            rowErrors.push(`Invalid non-numeric Qty: '${rawQty}'`);
          } else {
            material.quantity = parsedQty;
          }
        }

        if (rowErrors.length > 0) {
          validationErrors.push({ rowNumber, rowData: row, errors: rowErrors });
        } else {
          materials.push(material);
        }
      })
      .on('end', () => {
        // Attach errors to the array so upload.js (which currently expects an array)
        // doesn't break, but future code can access the errors.
        materials.validationErrors = validationErrors;
        resolve(materials);
      })
      .on('error', (error) => reject(error));
  });
}

module.exports = { processCsvFile };
