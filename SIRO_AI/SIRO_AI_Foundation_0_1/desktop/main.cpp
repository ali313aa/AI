#include <QApplication>
#include <QMainWindow>
#include <QWidget>
#include <QVBoxLayout>
#include <QHBoxLayout>
#include <QTextEdit>
#include <QLineEdit>
#include <QPushButton>
#include <QLabel>
#include <QNetworkAccessManager>
#include <QNetworkRequest>
#include <QNetworkReply>
#include <QJsonDocument>
#include <QJsonObject>
#include <QUrl>

class SiroWindow final : public QMainWindow {
    Q_OBJECT
public:
    SiroWindow() {
        setWindowTitle("SIRO AI");
        resize(900, 650);

        auto *central = new QWidget(this);
        auto *layout = new QVBoxLayout(central);
        auto *header = new QLabel("SIRO AI  |  Intelligent Assistant");
        header->setStyleSheet("font-size: 22px; font-weight: 700; padding: 12px;");
        chat = new QTextEdit;
        chat->setReadOnly(true);
        chat->setPlaceholderText("محادثة SIRO ستظهر هنا...");
        input = new QLineEdit;
        input->setPlaceholderText("اكتب رسالتك...");
        auto *send = new QPushButton("إرسال");
        auto *row = new QHBoxLayout;
        row->addWidget(input, 1);
        row->addWidget(send);
        layout->addWidget(header);
        layout->addWidget(chat, 1);
        layout->addLayout(row);
        setCentralWidget(central);

        connect(send, &QPushButton::clicked, this, &SiroWindow::sendMessage);
        connect(input, &QLineEdit::returnPressed, this, &SiroWindow::sendMessage);
        connect(&network, &QNetworkAccessManager::finished, this, &SiroWindow::handleReply);
    }

private slots:
    void sendMessage() {
        const QString message = input->text().trimmed();
        if (message.isEmpty()) return;
        chat->append("أنت: " + message);
        input->clear();

        QNetworkRequest request(QUrl("http://127.0.0.1:8000/v1/chat/completions"));
        request.setHeader(QNetworkRequest::ContentTypeHeader, "application/json");
        QJsonObject body;
        body["message"] = message;
        network.post(request, QJsonDocument(body).toJson());
    }

    void handleReply(QNetworkReply *reply) {
        const auto data = reply->readAll();
        if (reply->error() != QNetworkReply::NoError) {
            chat->append("SIRO: تعذر الاتصال بالنواة. تأكد أن خادم SIRO يعمل على المنفذ 8000.");
            reply->deleteLater();
            return;
        }
        const auto doc = QJsonDocument::fromJson(data);
        const QString answer = doc.object().value("reply").toString("لم يصل رد صالح.");
        chat->append("SIRO: " + answer);
        reply->deleteLater();
    }

private:
    QTextEdit *chat{};
    QLineEdit *input{};
    QNetworkAccessManager network;
};

#include "main.moc"

int main(int argc, char *argv[]) {
    QApplication app(argc, argv);
    SiroWindow window;
    window.show();
    return app.exec();
}
