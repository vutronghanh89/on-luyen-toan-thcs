// =========================================================================
// FILE: backend_google_sheets/Code.gs
// HƯỚNG DẪN: Dán mã này vào Google Apps Script của file HeThongThiTracNghiem
// để biến Google Sheets thành Database đám mây miễn phí cho Web App trên GitHub!
// =========================================================================

function doGet(e) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName("AppStateJSON") || ss.insertSheet("AppStateJSON");
  const val = sheet.getRange("A1").getValue();
  return ContentService.createTextOutput(val || "{}")
    .setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  try {
    const body = JSON.parse(e.postData.contents);
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName("AppStateJSON") || ss.insertSheet("AppStateJSON");
    
    if (body.action === "SAVE_STATE") {
      sheet.getRange("A1").setValue(JSON.stringify(body.payload));
      sheet.getRange("B1").setValue(new Date().toLocaleString("vi-VN"));
      return ContentService.createTextOutput(JSON.stringify({ success: true }))
        .setMimeType(ContentService.MimeType.JSON);
    }
    
    if (body.action === "GET_STATE") {
      const val = sheet.getRange("A1").getValue();
      return ContentService.createTextOutput(JSON.stringify({ success: true, data: val ? JSON.parse(val) : null }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    return ContentService.createTextOutput(JSON.stringify({ success: false, message: "Unknown action" }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({ success: false, error: err.message }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}
