/**
 * GOOGLE APPS SCRIPT BACKEND - HỆ THỐNG ÔN LUYỆN & THI TRẮC NGHIỆM TRỰC TUYẾN
 * Triển khai dưới dạng Web App: Execute as "Me", Who has access: "Anyone"
 */

function doGet(e) {
  return ContentService.createTextOutput(
    JSON.stringify({ status: 'ok', message: 'Exam Portal GAS API is running' })
  ).setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  try {
    var payload = JSON.parse(e.postData.contents || '{}');
    var action = payload.action || '';
    var ss = SpreadsheetApp.getActiveSpreadsheet();

    if (action === 'getState') {
      var state = readStateFromSheets(ss);
      return jsonOut({ status: 'ok', state: state });
    }

    if (action === 'saveState') {
      var st = payload.state;
      writeStateToSheets(ss, st);
      return jsonOut({ status: 'ok', state: st });
    }

    if (action === 'uploadExamFiles') {
      var rootId = payload.rootFolderId;
      var rootFolder = rootId ? DriveApp.getFolderById(rootId) : DriveApp.getRootFolder();
      var subFolder = rootFolder.createFolder(payload.examCode + ' - ' + payload.examTitle);
      subFolder.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);

      var examFileUrl = '';
      var answerFileUrl = '';

      if (payload.examFile && payload.examFile.base64) {
        var examBlob = Utilities.newBlob(
          Utilities.base64Decode(payload.examFile.base64),
          payload.examFile.mimeType || 'application/pdf',
          payload.examFile.name
        );
        var f1 = subFolder.createFile(examBlob);
        f1.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
        examFileUrl = 'https://drive.google.com/file/d/' + f1.getId() + '/preview';
      }

      if (payload.answerFile && payload.answerFile.base64) {
        var ansBlob = Utilities.newBlob(
          Utilities.base64Decode(payload.answerFile.base64),
          payload.answerFile.mimeType || 'application/pdf',
          payload.answerFile.name
        );
        var f2 = subFolder.createFile(ansBlob);
        f2.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
        answerFileUrl = 'https://drive.google.com/file/d/' + f2.getId() + '/preview';
      }

      return jsonOut({
        status: 'ok',
        folderUrl: subFolder.getUrl(),
        examFileUrl: examFileUrl,
        answerFileUrl: answerFileUrl
      });
    }

    if (action === 'uploadTopicFile') {
      var rId = payload.rootFolderId;
      var rFolder = rId ? DriveApp.getFolderById(rId) : DriveApp.getRootFolder();
      var tFolder = rFolder.createFolder(payload.topicId + ' - ' + payload.topicTitle);
      tFolder.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);

      var fileUrl = '';
      if (payload.topicFile && payload.topicFile.base64) {
        var blob = Utilities.newBlob(
          Utilities.base64Decode(payload.topicFile.base64),
          payload.topicFile.mimeType || 'application/pdf',
          payload.topicFile.name
        );
        var tf = tFolder.createFile(blob);
        tf.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
        fileUrl = 'https://drive.google.com/file/d/' + tf.getId() + '/preview';
      }

      return jsonOut({
        status: 'ok',
        folderUrl: tFolder.getUrl(),
        fileUrl: fileUrl
      });
    }

    return jsonOut({ status: 'error', message: 'Unknown action: ' + action });
  } catch (err) {
    return jsonOut({ status: 'error', message: err.toString() });
  }
}

function readStateFromSheets(ss) {
  var jsonSheet = ss.getSheetByName('AppStateJSON');
  if (jsonSheet) {
    var raw = jsonSheet.getRange('A1').getValue();
    if (raw) {
      return JSON.parse(raw);
    }
  }
  return null;
}

function writeStateToSheets(ss, state) {
  if (!state) return;
  var jsonSheet = ss.getSheetByName('AppStateJSON') || ss.insertSheet('AppStateJSON');
  jsonSheet.getRange('A1').setValue(JSON.stringify(state));
  jsonSheet.getRange('B1').setValue(
    'Cập nhật lần cuối: ' + Utilities.formatDate(new Date(), 'GMT+7', 'HH:mm:ss d/M/yyyy')
  );

  // Đồng bộ bảng Kết quả thi (KetQuaThi)
  if (Array.isArray(state.results)) {
    var kqSheet = ss.getSheetByName('KetQuaThi') || ss.insertSheet('KetQuaThi');
    kqSheet.clearContents();
    var rows = [
      [
        'MaKetQua',
        'HoTenHocSinh',
        'Lop',
        'MaDe',
        'TenDe',
        'DiemPhanI',
        'DiemPhanII',
        'DiemPhanIII',
        'TongDiem',
        'SoCauDung',
        'TongSoCau',
        'ThoiGianLamPhut',
        'ThoiDiemNop'
      ]
    ];
    state.results.forEach(function (r) {
      rows.push([
        r.id,
        r.studentName,
        r.studentClass || '',
        r.maDe,
        r.tenDe,
        r.scoreP1,
        r.scoreP2,
        r.scoreP3,
        r.totalScore,
        r.correctCount,
        r.totalQuestions || 22,
        r.durationMinutes,
        r.submittedAt
      ]);
    });
    kqSheet.getRange(1, 1, rows.length, rows[0].length).setValues(rows);
  }
}

function jsonOut(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON
  );
}
